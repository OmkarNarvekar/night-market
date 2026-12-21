import type { GameSystem } from '../system';
import { debtCeiling, hasService } from '../selectors';

/** The loan shark and the bank. The debt clock is the original game's heartbeat. */
export const financeSystem: GameSystem = {
  id: 'finance',

  onDayStart({ state, content, emit }) {
    if (state.day === 1) return;
    const cfg = content.config;
    const debtAdded = Math.round(state.debt * cfg.debtRate);
    const bankAdded = Math.round(state.bank * cfg.bankRate);
    state.debt += debtAdded;
    state.bank += bankAdded;
    if (debtAdded || bankAdded) emit({ type: 'interest', debtAdded, bankAdded });
  },

  onCommand({ state, content, emit }, cmd) {
    if (!['repay', 'borrow', 'deposit', 'withdraw'].includes(cmd.type)) return false;
    const amount = Math.floor((cmd as { amount: number }).amount);
    if (!(amount > 0)) return emit({ type: 'rejected', reason: 'Pick an amount.' }), true;

    if (cmd.type === 'repay' || cmd.type === 'borrow') {
      if (!hasService(state, content, 'shark')) return emit({ type: 'rejected', reason: 'The shark only does business in his own part of town.' }), true;
      if (cmd.type === 'repay') {
        const pay = Math.min(amount, state.debt, state.cash);
        if (pay <= 0) return emit({ type: 'rejected', reason: 'Nothing to repay.' }), true;
        state.cash -= pay;
        state.debt -= pay;
        emit({ type: 'finance', action: 'repay', amount: pay });
      } else {
        const room = debtCeiling(state, content) - state.debt;
        const take = Math.min(amount, room);
        if (take <= 0) return emit({ type: 'rejected', reason: "The shark won't lend you another cent." }), true;
        state.cash += take;
        state.debt += take;
        emit({ type: 'finance', action: 'borrow', amount: take });
      }
      return true;
    }

    if (!hasService(state, content, 'bank')) return emit({ type: 'rejected', reason: 'No bank here.' }), true;
    if (cmd.type === 'deposit') {
      const amt = Math.min(amount, state.cash);
      if (amt <= 0) return emit({ type: 'rejected', reason: 'No cash to deposit.' }), true;
      state.cash -= amt;
      state.bank += amt;
      emit({ type: 'finance', action: 'deposit', amount: amt });
    } else {
      const amt = Math.min(amount, state.bank);
      if (amt <= 0) return emit({ type: 'rejected', reason: 'Nothing in the bank.' }), true;
      state.bank -= amt;
      state.cash += amt;
      emit({ type: 'finance', action: 'withdraw', amount: amt });
    }
    return true;
  },
};
