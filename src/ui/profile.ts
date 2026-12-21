import { storage } from '../platform/storage';
import type { RunResult, RunState } from '../core/types';

/** Everything that persists between runs. Phase 4 adds Rep and unlocks here. */
export interface Profile {
  best: number;
  runs: number;
  muted: boolean;
  seenIntro: boolean;
  daily: { lastDate: string; streak: number; bestToday: number | null };
  history: { worth: number; grade: string; at: number; mode: string }[];
}

const KEY_PROFILE = 'nm.profile.v1';
const KEY_RUN = 'nm.run.v1';

const fresh = (): Profile => ({
  best: 0,
  runs: 0,
  muted: false,
  seenIntro: false,
  daily: { lastDate: '', streak: 0, bestToday: null },
  history: [],
});

export const todayKey = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function loadProfile(): Profile {
  return { ...fresh(), ...storage.get<Partial<Profile>>(KEY_PROFILE, {}) };
}

export function saveProfile(p: Profile): void {
  storage.set(KEY_PROFILE, p);
}

export function loadRun(): RunState | null {
  const r = storage.get<RunState | null>(KEY_RUN, null);
  return r && r.version === 1 && !r.over ? r : null;
}

export function saveRun(s: RunState | null): void {
  if (!s || s.over) storage.remove(KEY_RUN);
  else storage.set(KEY_RUN, s);
}

/** returns whether this result set a new personal best */
export function recordResult(p: Profile, r: RunResult): { newBest: boolean; prevBest: number } {
  const prevBest = p.best;
  const newBest = r.netWorth > p.best;
  p.best = Math.max(p.best, r.netWorth);
  p.runs += 1;
  p.history = [{ worth: r.netWorth, grade: r.grade.grade, at: Date.now(), mode: r.mode }, ...p.history].slice(0, 20);
  if (r.mode === 'daily') {
    const today = todayKey();
    const y = new Date();
    y.setDate(y.getDate() - 1);
    if (p.daily.lastDate !== today) {
      p.daily.streak = p.daily.lastDate === todayKey(y) ? p.daily.streak + 1 : 1;
      p.daily.lastDate = today;
      p.daily.bestToday = r.netWorth;
    } else {
      p.daily.bestToday = Math.max(p.daily.bestToday ?? r.netWorth, r.netWorth);
    }
  }
  saveProfile(p);
  return { newBest, prevBest };
}
