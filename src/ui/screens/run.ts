import type { Content, RunState } from '../../core/types';
import { activeEffect, avgCost, districtById, hasService, usedSpace } from '../../core/selectors';
import { el, esc, money, moneyShort } from '../dom';
import { Odometer } from '../components/odometer';
import { cityMapSvg } from '../components/cityMap';

export interface RunActions {
  openTrade(good: string): void;
  openTravel(): void;
  openFinance(): void;
  travelTo(district: string): void;
  endRun(): void;
  home(): void;
  toggleMute(): boolean;
}

/**
 * The main play screen. Built once per run, then patched on every state change
 * so animations (odometer, price rolls) carry across updates.
 */
export class RunScreen {
  readonly root: HTMLElement;
  private cash: Odometer;
  private prevDistrict = '';
  private mapSelected: string | null = null;

  constructor(
    private readonly content: Content,
    private state: RunState,
    private readonly actions: RunActions,
    muted: boolean,
  ) {
    this.root = el(`
      <main class="screen run-screen">
        <div class="run-main">
          <header class="hud">
            <div class="hud-row">
              <div class="hud-day">
                <div class="label">Day</div>
                <div class="day-num num"><b data-r="day"></b><span>/${content.config.days}</span></div>
              </div>
              <div class="hud-cash">
                <div class="label">Cash</div>
                <div class="cash num" data-r="cash"></div>
              </div>
              <div class="hud-tools">
                <button class="icon-btn" data-act="mute" aria-label="Sound">${muted ? iconMuted : iconSound}</button>
                <button class="icon-btn" data-act="home" aria-label="Menu">${iconMenu}</button>
              </div>
            </div>
            <div class="day-track" data-r="track"></div>
            <div class="hud-chips">
              <button class="chip chip-debt" data-act="finance"><span class="label">Debt</span><b class="num" data-r="debt"></b></button>
              <button class="chip" data-act="finance"><span class="label">Bank</span><b class="num" data-r="bank"></b></button>
              <div class="chip chip-coat"><span class="label">Coat</span><b class="num" data-r="coat"></b><i class="coat-bar"><i data-r="coatbar"></i></i></div>
            </div>
          </header>

          <section class="district" data-r="district"></section>
          <section class="news" data-r="news"></section>

          <section class="market" aria-label="Market">
            <div class="market-head"><span>Product</span><span>Price</span></div>
            <ul class="market-list" data-r="market"></ul>
          </section>

          <footer class="actionbar">
            <button class="btn btn-ghost" data-act="finance" data-r="finbtn">Shark &amp; Bank</button>
            <button class="btn btn-primary btn-travel" data-act="travel" data-r="travelbtn"></button>
          </footer>
        </div>
        <aside class="run-side">
          <div class="side-map" data-r="sidemap"></div>
          <div class="side-info" data-r="sideinfo"></div>
        </aside>
      </main>`);

    this.cash = new Odometer(this.ref('cash'), state.cash);
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.update(state);
  }

  ref(name: string): HTMLElement {
    return this.root.querySelector(`[data-r="${name}"]`) as HTMLElement;
  }

  setMuteIcon(muted: boolean) {
    this.root.querySelector('[data-act="mute"]')!.innerHTML = muted ? iconMuted : iconSound;
  }

  private onClick(e: Event) {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('[data-good]');
    if (row && !row.classList.contains('off')) return this.actions.openTrade(row.dataset.good!);
    const node = t.closest<HTMLElement>('[data-district]');
    if (node && this.root.querySelector('.side-map')?.contains(node)) {
      this.mapSelected = node.dataset.district === this.state.district ? null : node.dataset.district!;
      this.renderSide();
      return;
    }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'travel') {
      if (this.isLastDay()) this.actions.endRun();
      else this.actions.openTravel();
    } else if (act === 'finance') this.actions.openFinance();
    else if (act === 'home') this.actions.home();
    else if (act === 'mute') this.setMuteIcon(this.actions.toggleMute());
    else if (act === 'go' && this.mapSelected) {
      const to = this.mapSelected;
      this.mapSelected = null;
      this.actions.travelTo(to);
    }
  }

  private isLastDay() {
    return this.state.day >= this.content.config.days;
  }

  update(state: RunState): void {
    this.state = state;
    const c = this.content;
    const d = districtById(c, state.district);
    this.root.style.setProperty('--accent', d.color);

    this.ref('day').textContent = String(state.day).padStart(2, '0');
    this.cash.set(state.cash);
    this.ref('debt').textContent = moneyShort(state.debt);
    this.ref('debt').parentElement!.classList.toggle('is-zero', state.debt === 0);
    this.ref('bank').textContent = moneyShort(state.bank);
    const used = usedSpace(state, c);
    this.ref('coat').textContent = `${used}/${state.capacity}`;
    this.ref('coatbar').style.width = `${(used / state.capacity) * 100}%`;

    this.ref('track').innerHTML = Array.from({ length: c.config.days }, (_, i) => {
      const cls = i + 1 < state.day ? 'past' : i + 1 === state.day ? 'now' : '';
      return `<i class="${cls}"></i>`;
    }).join('');

    const arrived = this.prevDistrict !== state.district;
    this.prevDistrict = state.district;
    if (arrived) {
      this.ref('district').innerHTML = `
        <div class="district-name">${esc(d.name)}</div>
        <div class="district-meta">
          <span class="tagline">${esc(d.tagline)}</span>
          <span class="streak" data-r="streak"></span>
        </div>`;
      this.ref('district').classList.remove('enter');
      void this.ref('district').offsetWidth;
      this.ref('district').classList.add('enter');
    }
    this.renderStreak();
    this.renderNews();
    this.renderMarket(arrived);

    const fin = this.ref('finbtn');
    fin.classList.toggle('available', hasService(state, c, 'shark'));
    const tb = this.ref('travelbtn');
    tb.innerHTML = this.isLastDay()
      ? '<span>Cash out</span><small>End of day 30</small>'
      : `<span>Travel</span><small>${c.config.days - state.day} day${c.config.days - state.day === 1 ? '' : 's'} left</small>`;
    tb.classList.toggle('btn-final', this.isLastDay());
    this.renderSide();
  }

  renderStreak() {
    const s = this.ref('streak');
    if (!s) return;
    const n = this.state.streak;
    const cfg = this.content.config;
    const pct = Math.round(Math.min(cfg.streakBonusCap, cfg.streakBonusPerStep * Math.max(0, n - 1)) * 100);
    s.innerHTML = n >= 2 ? `<b>${n}x</b> streak <em>+${pct}%</em>` : '';
    s.classList.toggle('on', n >= 2);
  }

  popStreak() {
    const s = this.ref('streak');
    s?.classList.remove('pop');
    void s?.offsetWidth;
    s?.classList.add('pop');
  }

  private renderNews() {
    const items = [...this.state.effects].sort((a, b) => Number(b.local) - Number(a.local));
    this.ref('news').innerHTML = items.length
      ? items
          .map((e) => {
            const dc = districtById(this.content, e.district).color;
            return `<div class="news-item ${e.kind}${e.local ? ' local' : ''}" style="--dc:${dc}">
              <span class="news-tag">${e.local ? 'Here' : e.kind === 'spike' ? 'Spike' : 'Crash'}</span>
              <span class="news-text">${esc(e.text)}</span>
            </div>`;
          })
          .join('')
      : `<div class="news-item quiet"><span class="news-tag">Wire</span><span class="news-text">Quiet night. Prices are moving on their own.</span></div>`;
  }

  private renderMarket(animate: boolean) {
    const s = this.state;
    const prices = s.prices[s.district];
    const seen = s.lastSeen[s.district] ?? {};
    const rows = this.content.goods.map((g, i) => {
      const p = prices[g.id];
      const h = s.inventory[g.id];
      const fx = activeEffect(s, s.district, g.id);
      const owned = h ? `<span class="own">${h.qty} held · avg ${moneyShort(avgCost(s, g.id))}</span>` : '';
      if (p == null) {
        return `<li class="mrow off" style="--i:${i}"><div class="m-name"><span>${esc(g.name)}</span>${owned}</div><div class="m-price"><span class="none">not here today</span></div></li>`;
      }
      let delta = '';
      const prev = seen[g.id];
      if (prev) {
        const pct = Math.round(((p - prev) / prev) * 100);
        if (Math.abs(pct) >= 1) delta = `<span class="delta ${pct > 0 ? 'up' : 'down'}">${pct > 0 ? '▲' : '▼'}${Math.abs(pct)}%</span>`;
      }
      let pl = '';
      if (h) {
        const diff = p - avgCost(s, g.id);
        pl = ` pl-${diff >= 0 ? 'up' : 'down'}`;
      }
      const tag = fx ? `<span class="fx-tag ${fx.kind}">${fx.kind === 'spike' ? 'Hot' : 'Cheap'}</span>` : '';
      return `<li class="mrow${fx ? ` fx-${fx.kind}` : ''}${pl}" data-good="${g.id}" style="--i:${i}" role="button" tabindex="0">
        <div class="m-name"><span>${esc(g.name)}${tag}</span>${owned}</div>
        <div class="m-price"><b class="num">${money(p)}</b>${delta}</div>
      </li>`;
    });
    const list = this.ref('market');
    list.innerHTML = rows.join('');
    list.classList.toggle('roll', animate);
  }

  private renderSide() {
    const map = this.ref('sidemap');
    if (getComputedStyle(this.root.querySelector('.run-side')!).display === 'none') return;
    map.innerHTML = cityMapSvg(this.state, this.content, this.mapSelected);
    const info = this.ref('sideinfo');
    if (!this.mapSelected) {
      info.innerHTML = `<p class="side-hint">Tap a district to plan your next move.</p>`;
      return;
    }
    const d = districtById(this.content, this.mapSelected);
    const fx = this.state.effects.filter((e) => e.district === d.id && !e.local);
    info.innerHTML = `
      <div class="side-dest" style="--c:${d.color}">
        <div class="dest-name">${esc(d.name)}</div>
        <div class="dest-tag">${esc(d.tagline)}</div>
        ${fx.map((e) => `<div class="dest-news ${e.kind}">${esc(e.text)}</div>`).join('')}
        <button class="btn btn-primary" data-act="go" ${this.isLastDay() ? 'disabled' : ''}>Go · 1 day</button>
      </div>`;
  }
}

const iconSound = `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10"/></svg>`;
const iconMuted = `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 10l4 4M21 10l-4 4"/></svg>`;
const iconMenu = `<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>`;
