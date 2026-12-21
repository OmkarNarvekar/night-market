import goods from './goods.json';
import districts from './districts.json';
import marketEvents from './marketEvents.json';
import config from './config.json';
import type { Content } from '../core/types';

/**
 * All game content is data. Add a good, district or headline by editing the JSON;
 * the engine picks it up with no code changes.
 */
export const content: Content = {
  goods,
  districts,
  marketEvents,
  config,
} as Content;
