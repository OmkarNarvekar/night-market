import type { Command, Content, GameEvent, RunState } from './types';
import type { Rng } from './rng';

export interface SystemContext {
  state: RunState;
  content: Content;
  rng: Rng;
  emit(event: GameEvent): void;
}

/**
 * A system is a self-contained rule set. It reacts to run lifecycle hooks and
 * may handle commands. New mechanics (heat, encounters, crew...) are new systems.
 */
export interface GameSystem {
  id: string;
  /** once, when a run is created */
  onRunStart?(ctx: SystemContext): void;
  /** every new day, including day 1 */
  onDayStart?(ctx: SystemContext): void;
  /** after travel, once the new day is set up */
  onArrive?(ctx: SystemContext): void;
  /** return true if the command was handled */
  onCommand?(ctx: SystemContext, cmd: Command): boolean;
  /** after any handled command */
  afterCommand?(ctx: SystemContext, cmd: Command): void;
}
