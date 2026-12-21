import type { Content, DistrictDef, GoodDef, Grade, RunState } from './types';

export const goodById = (c: Content, id: string): GoodDef => {
  const g = c.goods.find((x) => x.id === id);
  if (!g) throw new Error(`Unknown good ${id}`);
  return g;
};

export const districtById = (c: Content, id: string): DistrictDef => {
  const d = c.districts.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown district ${id}`);
  return d;
};

export const usedSpace = (s: RunState, c: Content): number =>
  Object.entries(s.inventory).reduce((sum, [id, h]) => sum + h.qty * goodById(c, id).size, 0);

export const freeSpace = (s: RunState, c: Content): number => s.capacity - usedSpace(s, c);

/** cash on hand + bank - debt. Goods in your coat don't count until sold. */
export const netWorth = (s: RunState): number => s.cash + s.bank - s.debt;

export const gradeFor = (c: Content, worth: number): { grade: Grade; next: Grade | null } => {
  const sorted = [...c.config.grades].sort((a, b) => b.min - a.min);
  const i = sorted.findIndex((g) => worth >= g.min);
  const grade = sorted[Math.max(0, i)];
  const next = i > 0 ? sorted[i - 1] : null;
  return { grade, next };
};

export const hasService = (s: RunState, c: Content, svc: 'bank' | 'shark'): boolean =>
  districtById(c, s.district).services.includes(svc);

/** the shark lends up to this much total debt */
export const debtCeiling = (s: RunState, c: Content): number =>
  Math.round(c.config.startDebt * 3 + (s.cash + s.bank) * 0.5);

export const activeEffect = (s: RunState, district: string, good: string) =>
  s.effects.find((e) => e.district === district && e.good === good);

export const avgCost = (s: RunState, good: string): number => {
  const h = s.inventory[good];
  return h && h.qty > 0 ? h.cost / h.qty : 0;
};
