import type { GameSystem } from '../system';
import { marketSystem } from './market';
import { financeSystem } from './finance';
import { progressionSystem } from './progression';

/** Order matters: market sets prices before finance and progression read them. */
export const defaultSystems: GameSystem[] = [marketSystem, financeSystem, progressionSystem];
