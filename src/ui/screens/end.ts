import type { Content, RunResult } from '../../core/types';
import { el, esc, money, moneyShort } from '../dom';
import { Odometer } from '../components/odometer';

export interface EndActions {
  again(): void;
  daily(): void;
  home(): void;
}

export function endScreen(c: Content, r: RunResult, newBest: boolean, prevBest: number, actions: EndActions): HTMLElement {
  const next = r.nextGrade;
  // progress from this grade's floor toward the next grade: the near-miss bar
  const floor = Math.max(0, r.grade.min);
  const pct = next ? Math.max(0.03, Math.min(1, (r.netWorth - floor) / (next.min - floor))) : 1;
  const root = el(`
    <main class="screen end-screen grade-${r.grade.grade}">
      <div class="end-top">
        <div class="kicker">${r.mode === 'daily' ? 'Daily run' : 'Run complete'} · Day ${c.config.days}</div>
        <div class="grade-letter">${esc(r.grade.grade)}</div>
        <div class="grade-title">${esc(r.grade.title)}</div>
      </div>
      <div class="end-worth">
        <div class="label">Net worth</div>
        <div class="worth num" data-r="worth">$0</div>
        ${newBest ? '<div class="best-badge">New best</div>' : prevBest > 0 ? `<div class="best-line">Best ${moneyShort(prevBest)}</div>` : ''}
      </div>
      ${
        next
          ? `<div class="next-grade">
              <div class="next-bar"><i style="--p:${pct * 100}%"></i></div>
              <div class="next-text"><b>${moneyShort(next.min - r.netWorth)}</b> short of <b>${esc(next.grade)} · ${esc(next.title)}</b></div>
            </div>`
          : `<div class="next-grade"><div class="next-text">Top of the city. Nobody runs Grimm like you.</div></div>`
      }
      <dl class="end-stats">
        <div><dt>Best flip</dt><dd class="num">${moneyShort(r.stats.bestFlip)}</dd></div>
        <div><dt>Best streak</dt><dd class="num">${r.stats.bestStreak}x</dd></div>
        <div><dt>Spikes hit</dt><dd class="num">${r.stats.spikesHit}</dd></div>
        <div><dt>Trades</dt><dd class="num">${r.stats.trades}</dd></div>
      </dl>
      <nav class="end-actions">
        <button class="btn btn-primary btn-block" data-act="again">Run it back</button>
        <div class="end-row">
          <button class="btn btn-ghost" data-act="share">Share</button>
          <button class="btn btn-ghost" data-act="daily">Daily run</button>
          <button class="btn btn-ghost" data-act="home">Menu</button>
        </div>
      </nav>
    </main>`);

  const odo = new Odometer(root.querySelector('[data-r="worth"]') as HTMLElement, 0);
  setTimeout(() => odo.set(r.netWorth, 1400), 450);

  root.querySelector('[data-act="again"]')!.addEventListener('click', actions.again);
  root.querySelector('[data-act="daily"]')!.addEventListener('click', actions.daily);
  root.querySelector('[data-act="home"]')!.addEventListener('click', actions.home);
  root.querySelector('[data-act="share"]')!.addEventListener('click', async (e) => {
    const text = `Night Market · Grimm City\n${r.mode === 'daily' ? 'Daily run · ' : ''}Grade ${r.grade.grade} (${r.grade.title}) · ${money(r.netWorth)}\nBest flip ${moneyShort(r.stats.bestFlip)} · ${r.stats.bestStreak}x streak`;
    const btn = e.currentTarget as HTMLButtonElement;
    try {
      if (!navigator.share) throw new Error('no share');
      await navigator.share({ text });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return; // the player closed the share sheet
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Copied';
      } catch {
        btn.textContent = 'Unavailable';
      }
    }
  });
  return root;
}
