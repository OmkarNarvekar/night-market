import { el, moneyShort } from '../dom';
import type { Profile } from '../profile';
import { todayKey } from '../profile';

export interface TitleActions {
  onContinue: (() => void) | null;
  onNew: () => void;
  onDaily: () => void;
}

export function titleScreen(profile: Profile, actions: TitleActions): HTMLElement {
  const playedToday = profile.daily.lastDate === todayKey();
  const root = el(`
    <main class="screen title-screen">
      <div class="rain" aria-hidden="true"></div>
      <div class="title-skyline" aria-hidden="true">${skyline()}</div>
      <header class="title-head">
        <div class="kicker">Grimm City · 30 days</div>
        <h1 class="logo"><span>Night</span><span>Market</span></h1>
        <p class="title-sub">Borrowed cash. A loan shark's clock. One city, six districts.<br>Buy low, cross town, sell high.</p>
      </header>
      <nav class="title-actions">
        ${actions.onContinue ? '<button class="btn btn-primary" data-act="continue">Continue run</button>' : ''}
        <button class="btn ${actions.onContinue ? 'btn-ghost' : 'btn-primary'}" data-act="new">New run</button>
        <button class="btn btn-ghost btn-daily" data-act="daily">
          <span>Daily run</span>
          <small>${playedToday ? `Today's best ${moneyShort(profile.daily.bestToday ?? 0)}` : 'Same city for everyone today'}${profile.daily.streak > 1 ? ` · ${profile.daily.streak} day streak` : ''}</small>
        </button>
      </nav>
      <footer class="title-foot">
        ${profile.runs > 0 ? `<div>Best <b class="num">${moneyShort(profile.best)}</b> · ${profile.runs} run${profile.runs === 1 ? '' : 's'}</div>` : '<div>Pay off the shark. Get rich. Thirty days.</div>'}
      </footer>
    </main>`);
  root.querySelector('[data-act="continue"]')?.addEventListener('click', () => actions.onContinue?.());
  root.querySelector('[data-act="new"]')!.addEventListener('click', actions.onNew);
  root.querySelector('[data-act="daily"]')!.addEventListener('click', actions.onDaily);
  return root;
}

/** a deterministic skyline silhouette with a few lit windows */
function skyline(): string {
  let x = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const parts: string[] = [];
  const windows: string[] = [];
  while (x < 400) {
    const w = 18 + Math.floor(rnd() * 34);
    const h = 40 + Math.floor(rnd() * 120);
    parts.push(`<rect x="${x}" y="${200 - h}" width="${w - 2}" height="${h}"/>`);
    for (let wy = 200 - h + 8; wy < 192; wy += 10) {
      for (let wx = x + 4; wx < x + w - 6; wx += 7) {
        if (rnd() < 0.12) windows.push(`<rect x="${wx}" y="${wy}" width="3" height="4"/>`);
      }
    }
    x += w;
  }
  return `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice"><g class="bldg">${parts.join('')}</g><g class="win">${windows.join('')}</g></svg>`;
}
