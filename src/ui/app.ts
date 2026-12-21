import { Game } from '../core/game';
import { defaultSystems } from '../core/systems';
import { seedFromString } from '../core/rng';
import { districtById, goodById } from '../core/selectors';
import type { Command, Content, GameEvent, MarketEffect } from '../core/types';
import { sfx } from '../platform/audio';
import { Feedback } from './feedback';
import { moneyShort } from './dom';
import { loadProfile, loadRun, recordResult, saveProfile, saveRun, todayKey, type Profile } from './profile';
import { titleScreen } from './screens/title';
import { RunScreen } from './screens/run';
import { endScreen } from './screens/end';
import { openFinanceSheet, openTradeSheet, openTravelSheet } from './sheets';
import { arrivalCard, confirmDialog, travelTransition } from './overlays';
import type { Sheet } from './components/sheet';

/**
 * Wires the engine to the screens. Owns no game rules: it sends commands,
 * then turns the resulting events into motion, sound and feedback.
 */
export class App {
  private game: Game | null = null;
  private run: RunScreen | null = null;
  private profile: Profile = loadProfile();
  private feedback: Feedback;
  private stage: HTMLElement;
  private sheet: Sheet | null = null;
  private busy = false;

  constructor(private readonly root: HTMLElement, private readonly content: Content) {
    this.stage = document.createElement('div');
    this.stage.className = 'stage';
    const fx = document.createElement('div');
    fx.className = 'fx-layer';
    root.append(this.stage, fx);
    this.feedback = new Feedback(fx);
    sfx.setMuted(this.profile.muted);
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
  }

  start(): void {
    this.showTitle();
  }

  // ---------- screens ----------

  private mount(screen: HTMLElement) {
    this.sheet?.close();
    this.stage.replaceChildren(screen);
    requestAnimationFrame(() => screen.classList.add('shown'));
  }

  private showTitle() {
    this.run = null;
    const saved = loadRun();
    this.mount(
      titleScreen(this.profile, {
        onContinue: saved
          ? () => {
              this.game = Game.load(this.content, defaultSystems, saved);
              this.showRun();
            }
          : null,
        onNew: () => this.newRun('standard'),
        onDaily: () => this.newRun('daily'),
      }),
    );
  }

  private async newRun(mode: 'standard' | 'daily') {
    if (loadRun() && !(await confirmDialog(this.root, 'Start over?', 'Your current run will be lost.', 'Start new run'))) return;
    sfx.play('tap');
    const seed = mode === 'daily' ? seedFromString(`grimm-${todayKey()}`) : (Math.random() * 2 ** 32) >>> 0;
    const { game, events } = Game.newRun(this.content, defaultSystems, { seed, mode });
    this.game = game;
    saveRun(game.state);
    this.showRun();
    if (!this.profile.seenIntro) {
      this.profile.seenIntro = true;
      saveProfile(this.profile);
      await confirmDialog(
        this.root,
        'How it works',
        "You owe the shark $5,500 and it grows 10% a day. Tap a product to buy, travel across town, sell where it's pricier. Watch the news for spikes. In 30 days, whatever cash you have is your score.",
        "Let's go",
        'Skip',
      );
    }
    await this.handle(events);
  }

  private showRun() {
    const g = this.game!;
    this.run = new RunScreen(this.content, g.state, {
      openTrade: (good) => this.openSheet(() => openTradeSheet(this.root, g.state, this.content, good, (c) => this.dispatch(c))),
      openTravel: () => this.openSheet(() => openTravelSheet(this.root, g.state, this.content, (to) => this.travel(to))),
      openFinance: () => this.openSheet(() => openFinanceSheet(this.root, g.state, this.content, (c) => this.dispatch(c))),
      travelTo: (to) => this.travel(to),
      endRun: () => this.endRun(),
      home: () => this.showTitle(),
      toggleMute: () => {
        this.profile.muted = !this.profile.muted;
        sfx.setMuted(this.profile.muted);
        saveProfile(this.profile);
        return this.profile.muted;
      },
    }, this.profile.muted);
    this.mount(this.run.root);
  }

  private openSheet(make: () => Sheet) {
    if (this.busy) return;
    sfx.play('tap');
    this.sheet?.close();
    this.sheet = make();
  }

  // ---------- actions ----------

  private async dispatch(cmd: Command) {
    const g = this.game;
    if (!g || this.busy) return;
    const events = g.dispatch(cmd);
    saveRun(g.state);
    this.run?.update(g.state);
    await this.handle(events);
  }

  private async travel(to: string) {
    const g = this.game;
    if (!g || this.busy) return;
    this.busy = true;
    sfx.play('travel');
    const dest = districtById(this.content, to);
    const anim = travelTransition(this.root, dest, g.state.day + 1);
    await new Promise((r) => setTimeout(r, 480));
    const events = g.dispatch({ type: 'travel', to });
    saveRun(g.state);
    if (!g.state.over) this.run?.update(g.state);
    await anim;
    this.busy = false;
    sfx.play('arrive');
    await this.handle(events);
  }

  private async endRun() {
    const g = this.game;
    if (!g) return;
    const held = Object.values(g.state.inventory).reduce((a, h) => a + h.qty, 0);
    const ok = await confirmDialog(
      this.root,
      'Cash out',
      held > 0 ? `You still hold ${held} units. Anything unsold is worthless when the run ends.` : 'End the run and count your money?',
      'Cash out',
      'Keep playing',
    );
    if (ok) await this.dispatch({ type: 'endRun' });
  }

  // ---------- events -> feel ----------

  private async handle(events: GameEvent[]) {
    const cashEl = this.run?.ref('cash') ?? null;
    const locals: MarketEffect[] = [];
    let last: GameEvent | null = null;

    for (const e of events) {
      switch (e.type) {
        case 'rejected':
          sfx.play('reject');
          this.feedback.toast(e.reason, 'bad');
          break;
        case 'bought':
          sfx.play('buy');
          this.feedback.floater(cashEl, `-${moneyShort(e.qty * e.price)}`, 'bad');
          break;
        case 'sold': {
          const big = e.profit + e.bonus >= 25000;
          sfx.play(big ? 'bigSell' : 'sell', e.streak);
          if (e.profit > 0) {
            this.feedback.floater(cashEl, `+${moneyShort(e.profit + e.bonus)}`, e.bonus > 0 ? 'gold' : 'good');
            if (e.bonus > 0) setTimeout(() => this.feedback.toast(`Streak bonus +${moneyShort(e.bonus)}`, 'gold', 1600), 250);
            if (big) this.feedback.burst(cashEl);
            if (e.streak >= 2) this.run?.popStreak();
          } else if (e.profit < 0) {
            this.feedback.floater(cashEl, `${moneyShort(e.profit)} loss`, 'bad');
          } else {
            this.feedback.floater(cashEl, `+${moneyShort(e.qty * e.price)}`, 'good');
          }
          break;
        }
        case 'streakBroken':
          sfx.play('streakBreak');
          this.feedback.toast(`Sold at a loss. Your ${e.was}x streak is gone.`, 'bad');
          break;
        case 'marketMoved': {
          const g = goodById(this.content, e.good).name;
          const d = districtById(this.content, e.district).name;
          this.feedback.toast(
            e.direction === 'down' ? `You flooded ${d} with ${g}. Prices here will sag for a few days.` : `You cleaned out ${d}'s ${g}. Prices here will climb.`,
            'info',
            3200,
          );
          break;
        }
        case 'news':
          if (e.effect.local) locals.push(e.effect);
          else {
            sfx.play('news');
            this.feedback.toast(`News · ${e.effect.text}`, e.effect.kind === 'spike' ? 'gold' : 'info', 3400);
          }
          break;
        case 'interest':
          if (e.debtAdded > 0) this.feedback.floater(this.run?.ref('debt') ?? null, `+${moneyShort(e.debtAdded)}`, 'bad');
          break;
        case 'finance': {
          sfx.play('tap');
          const verb = { repay: 'Paid the shark', borrow: 'Borrowed', deposit: 'Deposited', withdraw: 'Withdrew' }[e.action];
          this.feedback.toast(`${verb} ${moneyShort(e.amount)}`, e.action === 'repay' ? 'good' : 'info');
          if (e.action === 'repay' && this.game?.state.debt === 0) {
            setTimeout(() => {
              sfx.play('milestone');
              this.feedback.banner('Debt cleared', 'The shark is off your back');
            }, 300);
          }
          break;
        }
        case 'milestone':
          setTimeout(() => {
            sfx.play('milestone');
            this.feedback.banner('Milestone', `${moneyShort(e.amount)} net worth`);
            this.feedback.burst(cashEl, 'var(--gold)');
          }, 500);
          break;
        case 'lastDay':
          last = e;
          break;
        case 'runEnded': {
          sfx.play('end');
          const { newBest, prevBest } = recordResult(this.profile, e.result);
          saveRun(null);
          this.mount(
            endScreen(this.content, e.result, newBest, prevBest, {
              again: () => this.newRun('standard'),
              daily: () => this.newRun('daily'),
              home: () => this.showTitle(),
            }),
          );
          return;
        }
        default:
          break;
      }
    }

    for (const fx of locals) {
      sfx.play('news');
      await arrivalCard(this.root, fx, districtById(this.content, fx.district).color);
    }
    if (last) this.feedback.banner('Last day', 'Sell everything before you cash out');
  }
}
