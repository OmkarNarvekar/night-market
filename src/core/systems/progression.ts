import type { GameSystem, SystemContext } from '../system';
import { netWorth } from '../selectors';

function checkMilestones({ state, content, emit }: SystemContext) {
  const worth = netWorth(state);
  state.stats.peakWorth = Math.max(state.stats.peakWorth, worth);
  const ms = content.config.milestones;
  while (state.milestoneIndex < ms.length && worth >= ms[state.milestoneIndex]) {
    emit({ type: 'milestone', amount: ms[state.milestoneIndex] });
    state.milestoneIndex += 1;
  }
}

/** In-run goals: a ladder of net-worth milestones and the last-day warning. */
export const progressionSystem: GameSystem = {
  id: 'progression',
  onDayStart(ctx) {
    if (ctx.state.day === ctx.content.config.days) ctx.emit({ type: 'lastDay' });
    checkMilestones(ctx);
  },
  afterCommand(ctx) {
    checkMilestones(ctx);
  },
};
