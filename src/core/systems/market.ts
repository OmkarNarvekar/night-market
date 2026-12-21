import type { GameSystem, SystemContext } from '../system';
import type { MarketEffect, MarketEventDef } from '../types';
import { activeEffect, districtById, freeSpace, goodById } from '../selectors';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function fill(text: string, good: string, district: string) {
  return text.replace('{good}', good).replace('{district}', district);
}

function rollEffect(ctx: SystemContext, districtId: string, local: boolean, duration: number): MarketEffect {
  const { content, rng } = ctx;
  const def: MarketEventDef = rng.pick(content.marketEvents);
  const pool = def.goods === '*' ? content.goods.map((g) => g.id) : def.goods;
  const goodId = rng.pick(pool);
  return {
    district: districtId,
    good: goodId,
    kind: def.kind,
    mult: rng.range(def.mult[0], def.mult[1]),
    daysLeft: duration,
    text: fill(def.text, goodById(content, goodId).name, districtById(content, districtId).name),
    local,
  };
}

function priceFor(ctx: SystemContext, districtId: string, goodId: string): number {
  const { state, content, rng } = ctx;
  const g = goodById(content, goodId);
  const d = districtById(content, districtId);
  const mid = (g.min + g.max) / 2;
  const half = (g.max - g.min) / 2;
  let p = mid + half * clamp(rng.gauss() * 0.55 + (rng.next() * 2 - 1) * g.volatility, -1, 1);
  p *= d.priceMods[goodId] ?? 1;
  p *= state.trend[goodId] ?? 1;
  p *= state.impact[districtId]?.[goodId] ?? 1;
  const fx = activeEffect(state, districtId, goodId);
  if (fx) p *= fx.mult;
  return Math.max(1, Math.round(p));
}

function generatePrices(ctx: SystemContext): void {
  const { state, content, rng } = ctx;
  for (const d of content.districts) {
    const row: Record<string, number | null> = {};
    for (const g of content.goods) {
      const forced = activeEffect(state, d.id, g.id);
      row[g.id] = forced || rng.chance(g.availability) ? priceFor(ctx, d.id, g.id) : null;
    }
    state.prices[d.id] = row;
  }
}

/** Prices, city news, and how your own trades bend the market. */
export const marketSystem: GameSystem = {
  id: 'market',

  onRunStart({ state, content }) {
    for (const g of content.goods) state.trend[g.id] = 1;
    for (const d of content.districts) {
      state.impact[d.id] = Object.fromEntries(content.goods.map((g) => [g.id, 1]));
    }
  },

  onDayStart(ctx) {
    const { state, content, rng } = ctx;
    const cfg = content.config;

    // age out old news
    state.effects = state.effects
      .map((e) => ({ ...e, daysLeft: e.daysLeft - 1 }))
      .filter((e) => e.daysLeft > 0);
    if (state.day === 1) state.effects = [];

    // city-wide drift: a slow random walk pulled back toward normal
    for (const g of content.goods) {
      const t = state.trend[g.id] ?? 1;
      state.trend[g.id] = clamp(t * Math.exp(rng.gauss() * 0.07) * 0.97 + 0.03, 0.65, 1.55);
    }
    // your trading's footprint fades by half each day
    for (const d of content.districts) {
      for (const g of content.goods) {
        const v = state.impact[d.id][g.id];
        state.impact[d.id][g.id] = 1 + (v - 1) * 0.5;
      }
    }

    // today's headline somewhere else in the city: a reason to race across town
    if (rng.chance(cfg.cityNewsChance)) {
      const others = content.districts.filter((d) => d.id !== state.district);
      const fx = rollEffect(ctx, rng.pick(others).id, false, cfg.newsDuration);
      if (!activeEffect(state, fx.district, fx.good)) {
        state.effects.push(fx);
        ctx.emit({ type: 'news', effect: fx });
      }
    }

    generatePrices(ctx);
  },

  onArrive(ctx) {
    const { state, content, rng } = ctx;
    // the classic Drug Wars surprise: something just happened right where you landed
    if (rng.chance(content.config.localEventChance)) {
      const fx = rollEffect(ctx, state.district, true, 1);
      if (!activeEffect(state, fx.district, fx.good)) {
        state.effects.push(fx);
        state.prices[state.district][fx.good] = priceFor(ctx, state.district, fx.good);
        ctx.emit({ type: 'news', effect: fx });
      }
    }
  },

  onCommand(ctx, cmd) {
    const { state, content, emit } = ctx;
    if (cmd.type !== 'buy' && cmd.type !== 'sell') return false;

    const good = goodById(content, cmd.good);
    const price = state.prices[state.district]?.[cmd.good];
    const qty = Math.floor(cmd.qty);
    if (!(qty > 0)) {
      emit({ type: 'rejected', reason: 'Pick an amount.' });
      return true;
    }
    if (price == null) {
      emit({ type: 'rejected', reason: `Nobody's dealing ${good.name} here today.` });
      return true;
    }
    const impact = state.impact[state.district];

    if (cmd.type === 'buy') {
      const cost = price * qty;
      if (cost > state.cash) return emit({ type: 'rejected', reason: "You can't afford that." }), true;
      if (qty * good.size > freeSpace(state, content)) return emit({ type: 'rejected', reason: 'No room in your coat.' }), true;
      state.cash -= cost;
      const h = (state.inventory[cmd.good] ??= { qty: 0, cost: 0 });
      h.qty += qty;
      h.cost += cost;
      impact[cmd.good] = Math.min(2, impact[cmd.good] * (1 + (0.1 * qty) / good.depth));
      state.stats.trades += 1;
      emit({ type: 'bought', good: cmd.good, qty, price });
      if (qty >= good.depth * 0.6) emit({ type: 'marketMoved', good: cmd.good, district: state.district, direction: 'up' });
      return true;
    }

    // sell
    const h = state.inventory[cmd.good];
    if (!h || h.qty < qty) return emit({ type: 'rejected', reason: "You don't have that many." }), true;
    const avg = h.cost / h.qty;
    const revenue = price * qty;
    const profit = Math.round(revenue - avg * qty);
    const cfg = content.config;
    let bonus = 0;
    if (profit > 0) {
      state.streak += 1;
      const rate = Math.min(cfg.streakBonusCap, cfg.streakBonusPerStep * (state.streak - 1));
      bonus = Math.round(profit * rate);
      state.stats.bestStreak = Math.max(state.stats.bestStreak, state.streak);
    } else if (profit < 0 && state.streak > 0) {
      emit({ type: 'streakBroken', was: state.streak });
      state.streak = 0;
    }
    state.cash += revenue + bonus;
    h.cost -= avg * qty;
    h.qty -= qty;
    if (h.qty === 0) delete state.inventory[cmd.good];
    impact[cmd.good] = Math.max(0.4, impact[cmd.good] * (1 - (0.1 * qty) / good.depth));
    state.stats.trades += 1;
    state.stats.bestFlip = Math.max(state.stats.bestFlip, profit + bonus);
    const fx = activeEffect(state, state.district, cmd.good);
    if (fx?.kind === 'spike' && profit > 0) state.stats.spikesHit += 1;
    emit({ type: 'sold', good: cmd.good, qty, price, profit, bonus, streak: state.streak });
    if (qty >= good.depth * 0.6) emit({ type: 'marketMoved', good: cmd.good, district: state.district, direction: 'down' });
    return true;
  },
};
