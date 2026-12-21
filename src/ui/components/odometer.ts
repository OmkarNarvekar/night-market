import { money, reducedMotion } from '../dom';

/**
 * Counts a number up or down with an ease-out, like a cash register.
 * Uses tabular figures in CSS so digits never jitter.
 */
export class Odometer {
  private value: number;
  private raf = 0;

  constructor(
    private readonly node: HTMLElement,
    initial: number,
    private readonly format: (n: number) => string = money,
  ) {
    this.value = initial;
    node.textContent = format(initial);
  }

  set(target: number, ms = 700): void {
    cancelAnimationFrame(this.raf);
    const from = this.value;
    if (from === target || reducedMotion()) {
      this.value = target;
      this.node.textContent = this.format(target);
      return;
    }
    const dir = target > from ? 'up' : 'down';
    this.node.classList.remove('tick-up', 'tick-down');
    void this.node.offsetWidth;
    this.node.classList.add(`tick-${dir}`);
    const start = performance.now();
    const dur = Math.min(1400, ms + Math.log10(Math.abs(target - from) + 1) * 60);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - t, 4);
      this.value = from + (target - from) * e;
      this.node.textContent = this.format(this.value);
      if (t < 1) this.raf = requestAnimationFrame(step);
      else this.value = target;
    };
    this.raf = requestAnimationFrame(step);
  }
}
