/**
 * Tiny synthesized sound kit. No audio files: every sound is built from
 * oscillators and noise, so the game stays one small download.
 * iOS needs a user gesture before audio can start; call unlock() on first tap.
 */
type Cue = 'tap' | 'buy' | 'sell' | 'bigSell' | 'reject' | 'news' | 'travel' | 'arrive' | 'milestone' | 'streakBreak' | 'end';

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  private tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slideTo?: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.master!);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private noise(at: number, dur: number, from: number, to: number, vol = 0.12) {
    const c = this.ctx!;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(at);
  }

  /** streak raises the pitch of sell sounds, so a hot run sounds hot */
  play(cue: Cue, streak = 0): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + 0.005;
    const up = Math.pow(2, Math.min(streak, 8) / 12);
    switch (cue) {
      case 'tap':
        this.tone(880, t, 0.05, 'triangle', 0.06);
        break;
      case 'buy':
        this.tone(330, t, 0.09, 'triangle', 0.14);
        this.tone(247, t + 0.05, 0.12, 'triangle', 0.1);
        break;
      case 'sell':
        this.tone(523 * up, t, 0.1, 'triangle', 0.16);
        this.tone(784 * up, t + 0.07, 0.16, 'triangle', 0.14);
        break;
      case 'bigSell':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f * up, t + i * 0.06, 0.22, 'triangle', 0.15));
        this.noise(t, 0.35, 2000, 6000, 0.05);
        break;
      case 'reject':
        this.tone(140, t, 0.16, 'square', 0.07, 90);
        break;
      case 'news':
        this.tone(196, t, 0.25, 'sawtooth', 0.05);
        this.tone(147, t + 0.12, 0.3, 'sawtooth', 0.05);
        break;
      case 'travel':
        this.noise(t, 0.7, 300, 2400, 0.14);
        break;
      case 'arrive':
        this.tone(392, t, 0.18, 'sine', 0.12);
        this.tone(587, t + 0.09, 0.26, 'sine', 0.1);
        break;
      case 'milestone':
        [392, 494, 587, 784].forEach((f, i) => this.tone(f, t + i * 0.08, 0.35, 'sine', 0.13));
        break;
      case 'streakBreak':
        this.tone(330, t, 0.2, 'sine', 0.1, 165);
        break;
      case 'end':
        [262, 330, 392, 523].forEach((f, i) => this.tone(f, t + i * 0.12, 0.6, 'triangle', 0.12));
        break;
    }
  }
}

export const sfx = new Sfx();
