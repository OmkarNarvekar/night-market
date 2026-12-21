import { el } from '../dom';

/**
 * Bottom sheet: slides up over the game, dismiss by tapping the scrim,
 * the close button, or dragging down on the handle.
 */
export class Sheet {
  readonly root: HTMLElement;
  readonly body: HTMLElement;
  private closed = false;

  constructor(host: HTMLElement, opts: { title?: string; accent?: string; className?: string } = {}) {
    this.root = el(`
      <div class="sheet-wrap ${opts.className ?? ''}">
        <div class="sheet-scrim"></div>
        <section class="sheet" role="dialog" aria-modal="true" style="--accent:${opts.accent ?? 'var(--paper)'}">
          <div class="sheet-handle"><span></span></div>
          <div class="sheet-body"></div>
        </section>
      </div>`);
    this.body = this.root.querySelector('.sheet-body')!;
    this.root.querySelector('.sheet-scrim')!.addEventListener('click', () => this.close());
    this.bindDrag(this.root.querySelector('.sheet') as HTMLElement);
    host.appendChild(this.root);
    requestAnimationFrame(() => this.root.classList.add('open'));
  }

  onClose?: () => void;

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.classList.remove('open');
    this.root.classList.add('closing');
    setTimeout(() => this.root.remove(), 260);
    this.onClose?.();
  }

  private bindDrag(sheet: HTMLElement) {
    const handle = sheet.querySelector('.sheet-handle') as HTMLElement;
    let y0 = 0;
    let dy = 0;
    let dragging = false;
    handle.addEventListener('pointerdown', (e) => {
      dragging = true;
      y0 = e.clientY;
      dy = 0;
      handle.setPointerCapture(e.pointerId);
      sheet.style.transition = 'none';
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      dy = Math.max(0, e.clientY - y0);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (dy > 90) this.close();
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
}
