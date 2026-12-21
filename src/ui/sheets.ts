import type { Command, Content, RunState } from '../core/types';
import { activeEffect, avgCost, debtCeiling, districtById, freeSpace, goodById, hasService } from '../core/selectors';
import { Sheet } from './components/sheet';
import { cityMapSvg } from './components/cityMap';
import { esc, money, moneyShort } from './dom';

type Dispatch = (cmd: Command) => void;

/** Quantity picker shared by trade and finance: big number, slider, quick chips. */
function amountPicker(max: number, initial: number, fmt: (n: number) => string, step = 1) {
  const wrap = document.createElement('div');
  wrap.className = 'picker';
  wrap.innerHTML = `
    <div class="picker-value num" data-r="val"></div>
    <input type="range" min="0" max="${Math.max(0, max)}" step="${step}" value="${initial}" ${max <= 0 ? 'disabled' : ''}/>
    <div class="picker-quick">
      <button data-q="0.25">¼</button><button data-q="0.5">½</button><button data-q="1">Max</button>
    </div>`;
  const input = wrap.querySelector('input')!;
  const val = wrap.querySelector('[data-r="val"]') as HTMLElement;
  let onChange: (n: number) => void = () => {};
  const set = (n: number) => {
    const v = Math.max(0, Math.min(max, Math.round(n / step) * step));
    input.value = String(v);
    val.textContent = fmt(v);
    input.style.setProperty('--fill', `${max > 0 ? (v / max) * 100 : 0}%`);
    onChange(v);
  };
  input.addEventListener('input', () => set(Number(input.value)));
  wrap.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) =>
    b.addEventListener('click', () => set(Math.floor(max * Number(b.dataset.q)))),
  );
  return {
    el: wrap,
    get value() {
      return Number(input.value);
    },
    set,
    listen(fn: (n: number) => void) {
      onChange = fn;
      set(initial);
    },
  };
}

export function openTradeSheet(host: HTMLElement, s: RunState, c: Content, goodId: string, dispatch: Dispatch): Sheet {
  const g = goodById(c, goodId);
  const price = s.prices[s.district][goodId]!;
  const held = s.inventory[goodId]?.qty ?? 0;
  const avg = avgCost(s, goodId);
  const maxBuy = Math.max(0, Math.min(Math.floor(s.cash / price), Math.floor(freeSpace(s, c) / g.size)));
  const fx = activeEffect(s, s.district, goodId);
  const d = districtById(c, s.district);

  const sheet = new Sheet(host, { accent: d.color, className: 'trade-sheet' });
  let mode: 'buy' | 'sell' = held > 0 && price >= avg ? 'sell' : maxBuy > 0 || held === 0 ? 'buy' : 'sell';

  sheet.body.innerHTML = `
    <header class="sheet-head">
      <div>
        <div class="kicker">${esc(d.name)}${fx ? ` · <span class="fx-tag ${fx.kind}">${fx.kind === 'spike' ? 'Hot' : 'Cheap'}</span>` : ''}</div>
        <h2>${esc(g.name)}</h2>
      </div>
      <div class="sheet-price num">${money(price)}<small>per unit</small></div>
    </header>
    <div class="trade-held">${
      held
        ? `You hold <b>${held}</b> · avg <b>${money(avg)}</b> · <span class="${price >= avg ? 'up' : 'down'}">${price >= avg ? '+' : ''}${money(price - avg)} each</span>`
        : 'You hold none.'
    }</div>
    <div class="seg" role="tablist">
      <button data-mode="buy" ${maxBuy === 0 ? 'class="dim"' : ''}>Buy <small>max ${maxBuy}</small></button>
      <button data-mode="sell" ${held === 0 ? 'class="dim"' : ''}>Sell <small>max ${held}</small></button>
    </div>
    <div data-r="picker"></div>
    <div class="trade-total"><span data-r="totlabel"></span><b class="num" data-r="total"></b></div>
    <button class="btn btn-primary btn-block" data-r="confirm"></button>`;

  const pickerHost = sheet.body.querySelector('[data-r="picker"]') as HTMLElement;
  const total = sheet.body.querySelector('[data-r="total"]') as HTMLElement;
  const totLabel = sheet.body.querySelector('[data-r="totlabel"]') as HTMLElement;
  const confirm = sheet.body.querySelector('[data-r="confirm"]') as HTMLButtonElement;
  let picker: ReturnType<typeof amountPicker>;

  const build = () => {
    sheet.body.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    const max = mode === 'buy' ? maxBuy : held;
    picker = amountPicker(max, max, (n) => `${n}`);
    pickerHost.replaceChildren(picker.el);
    picker.listen((n) => {
      totLabel.textContent = mode === 'buy' ? 'Cost' : 'You get';
      total.textContent = money(n * price);
      if (mode === 'sell' && n > 0) {
        const p = Math.round((price - avg) * n);
        total.innerHTML = `${money(n * price)} <em class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '+' : ''}${moneyShort(p)}</em>`;
      }
      confirm.textContent = n > 0 ? `${mode === 'buy' ? 'Buy' : 'Sell'} ${n} ${g.name}` : mode === 'buy' ? (maxBuy ? 'Pick an amount' : "Can't buy any") : 'Nothing to sell';
      confirm.disabled = n <= 0;
      confirm.classList.toggle('btn-sell', mode === 'sell');
    });
  };
  sheet.body.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => {
      mode = b.dataset.mode as 'buy' | 'sell';
      build();
    }),
  );
  confirm.addEventListener('click', () => {
    const qty = picker.value;
    if (qty <= 0) return;
    sheet.close();
    dispatch({ type: mode, good: goodId, qty });
  });
  build();
  return sheet;
}

export function openTravelSheet(host: HTMLElement, s: RunState, c: Content, go: (to: string) => void): Sheet {
  const sheet = new Sheet(host, { className: 'travel-sheet' });
  let selected: string | null = null;
  const render = () => {
    const d = selected ? districtById(c, selected) : null;
    const fx = d ? s.effects.filter((e) => e.district === d.id && !e.local) : [];
    sheet.body.innerHTML = `
      <header class="sheet-head"><div><div class="kicker">Day ${s.day} of ${c.config.days} · each trip takes a day</div><h2>Where to?</h2></div></header>
      <div class="map-frame">${cityMapSvg(s, c, selected)}</div>
      <div class="travel-dest" style="--c:${d?.color ?? 'var(--line)'}">
        ${
          d
            ? `<div class="dest-name">${esc(d.name)}</div><div class="dest-tag">${esc(d.tagline)}${d.services.length ? ' · Shark and bank here' : ''}</div>
               ${fx.map((e) => `<div class="dest-news ${e.kind}">${esc(e.text)}</div>`).join('')}`
            : `<div class="dest-tag">Tap a district. Markers show today's news.</div>`
        }
      </div>
      <button class="btn btn-primary btn-block" data-r="go" ${d ? '' : 'disabled'}>${d ? `Go to ${esc(d.name)}` : 'Pick a district'}</button>`;
    sheet.body.querySelectorAll<SVGGElement>('[data-district]').forEach((n) =>
      n.addEventListener('click', () => {
        const id = n.dataset.district!;
        selected = id === s.district ? null : id;
        render();
      }),
    );
    sheet.body.querySelector('[data-r="go"]')!.addEventListener('click', () => {
      if (!selected) return;
      sheet.close();
      go(selected);
    });
  };
  render();
  return sheet;
}

export function openFinanceSheet(host: HTMLElement, s: RunState, c: Content, dispatch: Dispatch): Sheet {
  const sheet = new Sheet(host, { accent: districtById(c, c.config.startDistrict).color, className: 'finance-sheet' });
  const here = hasService(s, c, 'shark');
  const rate = Math.round(c.config.debtRate * 100);
  const bankRate = Math.round(c.config.bankRate * 100);
  const home = districtById(c, c.config.startDistrict).name;

  if (!here) {
    sheet.body.innerHTML = `
      <header class="sheet-head"><div><div class="kicker">Shark &amp; Bank</div><h2>Not in this part of town</h2></div></header>
      <div class="fin-cards">
        <div class="fin-card bad"><span class="label">Debt</span><b class="num">${money(s.debt)}</b><small>grows ${rate}% a day</small></div>
        <div class="fin-card"><span class="label">Bank</span><b class="num">${money(s.bank)}</b><small>earns ${bankRate}% a day</small></div>
      </div>
      <p class="fin-note">The shark and the bank both work out of the <b>${esc(home)}</b>. Head there to pay down debt or stash cash.</p>`;
    return sheet;
  }

  type Act = 'repay' | 'borrow' | 'deposit' | 'withdraw';
  const limits: Record<Act, number> = {
    repay: Math.min(s.debt, s.cash),
    borrow: Math.max(0, debtCeiling(s, c) - s.debt),
    deposit: s.cash,
    withdraw: s.bank,
  };
  const labels: Record<Act, string> = { repay: 'Repay', borrow: 'Borrow', deposit: 'Deposit', withdraw: 'Withdraw' };
  let act: Act = s.debt > 0 && s.cash > 0 ? 'repay' : 'deposit';

  sheet.body.innerHTML = `
    <header class="sheet-head"><div><div class="kicker">${esc(home)}</div><h2>Shark &amp; Bank</h2></div></header>
    <div class="fin-cards">
      <div class="fin-card bad"><span class="label">Debt</span><b class="num">${money(s.debt)}</b><small>grows ${rate}% a day</small></div>
      <div class="fin-card"><span class="label">Bank</span><b class="num">${money(s.bank)}</b><small>earns ${bankRate}% a day</small></div>
    </div>
    <div class="seg seg-4">${(Object.keys(labels) as Act[])
      .map((a) => `<button data-a="${a}" ${limits[a] <= 0 ? 'class="dim"' : ''}>${labels[a]}</button>`)
      .join('')}</div>
    <div data-r="picker"></div>
    <button class="btn btn-primary btn-block" data-r="confirm"></button>`;

  const pickerHost = sheet.body.querySelector('[data-r="picker"]') as HTMLElement;
  const confirm = sheet.body.querySelector('[data-r="confirm"]') as HTMLButtonElement;
  let picker: ReturnType<typeof amountPicker>;
  const build = () => {
    sheet.body.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.classList.toggle('on', b.dataset.a === act));
    const max = limits[act];
    const step = max > 20000 ? 100 : 1;
    picker = amountPicker(max, max, money, step);
    pickerHost.replaceChildren(picker.el);
    picker.listen((n) => {
      confirm.textContent = n > 0 ? `${labels[act]} ${money(n)}` : `Nothing to ${labels[act].toLowerCase()}`;
      confirm.disabled = n <= 0;
    });
  };
  sheet.body.querySelectorAll<HTMLElement>('[data-a]').forEach((b) =>
    b.addEventListener('click', () => {
      act = b.dataset.a as Act;
      build();
    }),
  );
  confirm.addEventListener('click', () => {
    // Max always means "all of it", even when the slider snaps to 100s
    const v = picker.value >= limits[act] - 100 ? limits[act] : picker.value;
    if (v <= 0) return;
    sheet.close();
    dispatch({ type: act, amount: v });
  });
  build();
  return sheet;
}
