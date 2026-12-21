import { el, esc, reducedMotion } from './dom';

/** Short-lived feedback: toasts, floating numbers and celebratory bursts. */
export class Feedback {
  private toasts: HTMLElement;

  constructor(private readonly layer: HTMLElement) {
    this.toasts = el('<div class="toasts" aria-live="polite"></div>');
    layer.appendChild(this.toasts);
  }

  toast(text: string, tone: 'info' | 'good' | 'bad' | 'gold' = 'info', ms = 2200): void {
    const t = el(`<div class="toast toast-${tone}">${esc(text)}</div>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 300);
    }, ms);
  }

  /** a number that rises from an element and fades, like +$4,200 */
  floater(anchor: Element | null, text: string, tone: 'good' | 'bad' | 'gold' = 'good'): void {
    const r = anchor?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const y = r ? r.top + r.height / 2 : window.innerHeight / 2;
    const f = el(`<div class="floater floater-${tone}">${esc(text)}</div>`);
    f.style.left = `${x}px`;
    f.style.top = `${y}px`;
    this.layer.appendChild(f);
    setTimeout(() => f.remove(), 1300);
  }

  /** a restrained radial burst of short lines, for big moments only */
  burst(anchor: Element | null, color = 'var(--gold)'): void {
    if (reducedMotion()) return;
    const r = anchor?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const y = r ? r.top + r.height / 2 : window.innerHeight / 2;
    const b = el('<div class="burst"></div>');
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    b.style.setProperty('--c', color);
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.style.setProperty('--a', `${(360 / 14) * i + (i % 2) * 8}deg`);
      s.style.setProperty('--d', `${48 + (i % 3) * 18}px`);
      b.appendChild(s);
    }
    this.layer.appendChild(b);
    setTimeout(() => b.remove(), 900);
  }

  /** a full-width banner for milestones */
  banner(kicker: string, title: string): void {
    const b = el(`<div class="banner"><div class="banner-kicker">${esc(kicker)}</div><div class="banner-title">${esc(title)}</div></div>`);
    this.layer.appendChild(b);
    setTimeout(() => b.classList.add('out'), 1700);
    setTimeout(() => b.remove(), 2100);
  }
}
