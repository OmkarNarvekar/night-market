import type { DistrictDef, MarketEffect } from '../core/types';
import { el, esc, wait } from './dom';

/** The beat between districts: day flips, the destination slides in. */
export async function travelTransition(host: HTMLElement, to: DistrictDef, day: number): Promise<void> {
  const o = el(`
    <div class="travel-overlay" style="--c:${to.color}">
      <div class="travel-lights" aria-hidden="true">${'<i></i>'.repeat(9)}</div>
      <div class="travel-card">
        <div class="travel-day num">Day <b>${String(day).padStart(2, '0')}</b></div>
        <div class="travel-name">${esc(to.name)}</div>
        <div class="travel-bar"><i></i></div>
      </div>
    </div>`);
  host.appendChild(o);
  requestAnimationFrame(() => o.classList.add('in'));
  await wait(1050);
  o.classList.add('out');
  setTimeout(() => o.remove(), 380);
  await wait(160);
}

/** Something happened right where you landed: a held reveal you have to acknowledge. */
export function arrivalCard(host: HTMLElement, fx: MarketEffect, color: string): Promise<void> {
  return new Promise((resolve) => {
    const o = el(`
      <div class="arrival-wrap">
        <div class="arrival-card ${fx.kind}" style="--c:${color}">
          <div class="kicker">${fx.kind === 'spike' ? 'Prices spiking here' : 'Prices crashing here'}</div>
          <p>${esc(fx.text)}</p>
          <button class="btn btn-primary btn-block">${fx.kind === 'spike' ? 'Time to sell' : 'Time to buy'}</button>
        </div>
      </div>`);
    host.appendChild(o);
    requestAnimationFrame(() => o.classList.add('in'));
    const done = () => {
      o.classList.remove('in');
      o.classList.add('out');
      setTimeout(() => o.remove(), 260);
      resolve();
    };
    o.querySelector('button')!.addEventListener('click', done);
  });
}

/** Simple confirm dialog for destructive choices (abandon run, cash out early). */
export function confirmDialog(host: HTMLElement, title: string, body: string, yes: string, no = 'Cancel'): Promise<boolean> {
  return new Promise((resolve) => {
    const o = el(`
      <div class="arrival-wrap">
        <div class="arrival-card dialog">
          <div class="kicker">${esc(title)}</div>
          <p>${esc(body)}</p>
          <div class="dialog-row">
            <button class="btn btn-ghost" data-v="0">${esc(no)}</button>
            <button class="btn btn-primary" data-v="1">${esc(yes)}</button>
          </div>
        </div>
      </div>`);
    host.appendChild(o);
    requestAnimationFrame(() => o.classList.add('in'));
    o.querySelectorAll<HTMLButtonElement>('[data-v]').forEach((b) =>
      b.addEventListener('click', () => {
        o.classList.remove('in');
        setTimeout(() => o.remove(), 220);
        resolve(b.dataset.v === '1');
      }),
    );
  });
}
