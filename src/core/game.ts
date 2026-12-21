import { Rng } from './rng';
import type { GameSystem, SystemContext } from './system';
import type { Command, Content, GameEvent, RunState } from './types';
import { gradeFor, netWorth } from './selectors';

export interface NewRunOptions {
  seed: number;
  mode: RunState['mode'];
}

/**
 * The engine: owns the run state, runs systems, turns commands into events.
 * It has no DOM and no timing, so it can run headless for balance sims.
 */
export class Game {
  private events: GameEvent[] = [];

  private constructor(
    public state: RunState,
    public readonly content: Content,
    private readonly systems: GameSystem[],
  ) {}

  static newRun(content: Content, systems: GameSystem[], opts: NewRunOptions): { game: Game; events: GameEvent[] } {
    const cfg = content.config;
    const state: RunState = {
      version: 1,
      seed: opts.seed,
      mode: opts.mode,
      rng: opts.seed | 0,
      day: 1,
      cash: cfg.startCash,
      bank: 0,
      debt: cfg.startDebt,
      capacity: cfg.capacity,
      district: cfg.startDistrict,
      inventory: {},
      prices: {},
      trend: {},
      impact: {},
      lastSeen: {},
      effects: [],
      streak: 0,
      milestoneIndex: 0,
      over: false,
      stats: { trades: 0, bestFlip: 0, bestStreak: 0, peakWorth: cfg.startCash - cfg.startDebt, spikesHit: 0 },
    };
    const game = new Game(state, content, systems);
    const ctx = game.ctx();
    for (const s of systems) s.onRunStart?.(ctx);
    game.startDay();
    for (const s of systems) s.onArrive?.(ctx);
    return { game, events: game.flush() };
  }

  static load(content: Content, systems: GameSystem[], state: RunState): Game {
    return new Game(state, content, systems);
  }

  dispatch(cmd: Command): GameEvent[] {
    if (this.state.over) return [{ type: 'rejected', reason: 'The run is over.' }];
    const ctx = this.ctx();

    if (cmd.type === 'travel') {
      this.travel(cmd.to);
    } else if (cmd.type === 'endRun') {
      this.endRun();
    } else {
      const handled = this.systems.some((s) => s.onCommand?.(ctx, cmd));
      if (!handled) this.emit({ type: 'rejected', reason: `Unknown command ${cmd.type}` });
    }
    if (!this.state.over) for (const s of this.systems) s.afterCommand?.(ctx, cmd);
    return this.flush();
  }

  private travel(to: string): void {
    const s = this.state;
    if (to === s.district) {
      this.emit({ type: 'rejected', reason: "You're already here." });
      return;
    }
    if (!this.content.districts.some((d) => d.id === to)) {
      this.emit({ type: 'rejected', reason: 'No such place.' });
      return;
    }
    // remember what prices looked like when we left, for the arrows next visit
    const here = s.prices[s.district];
    if (here) {
      s.lastSeen[s.district] = Object.fromEntries(
        Object.entries(here).filter(([, p]) => p != null) as [string, number][],
      );
    }
    if (s.day >= this.content.config.days) {
      this.endRun();
      return;
    }
    s.day += 1;
    s.district = to;
    this.startDay();
    const ctx = this.ctx();
    for (const sys of this.systems) sys.onArrive?.(ctx);
    this.emit({ type: 'arrived', district: to, day: s.day });
  }

  private startDay(): void {
    const ctx = this.ctx();
    for (const s of this.systems) s.onDayStart?.(ctx);
    this.emit({ type: 'dayStarted', day: this.state.day });
  }

  private endRun(): void {
    const s = this.state;
    s.over = true;
    const worth = netWorth(s);
    const { grade, next } = gradeFor(this.content, worth);
    this.emit({
      type: 'runEnded',
      result: { netWorth: worth, grade, nextGrade: next, stats: { ...s.stats }, mode: s.mode, seed: s.seed },
    });
  }

  private ctx(): SystemContext {
    return {
      state: this.state,
      content: this.content,
      rng: new Rng(this.state),
      emit: (e) => this.emit(e),
    };
  }

  private emit(e: GameEvent): void {
    this.events.push(e);
  }

  private flush(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
