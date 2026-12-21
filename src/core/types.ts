export type GoodId = string;
export type DistrictId = string;

// ---------- Content (data files) ----------

export interface GoodDef {
  id: GoodId;
  name: string;
  min: number;
  max: number;
  /** 0..1, how far a day's price can swing from the middle of its band */
  volatility: number;
  /** chance the good is on offer in a district on a given day */
  availability: number;
  /** inventory slots per unit */
  size: number;
  /** units a district absorbs before your trades move its price about 10% */
  depth: number;
}

export type Service = 'bank' | 'shark';

export interface DistrictDef {
  id: DistrictId;
  name: string;
  tagline: string;
  color: string;
  /** position on the 360x520 city map */
  x: number;
  y: number;
  services: Service[];
  priceMods: Partial<Record<GoodId, number>>;
}

export interface MarketEventDef {
  id: string;
  kind: 'spike' | 'crash';
  goods: GoodId[] | '*';
  mult: [number, number];
  /** {good} and {district} are filled in */
  text: string;
}

export interface Grade {
  grade: string;
  min: number;
  title: string;
}

export interface RunConfig {
  days: number;
  startCash: number;
  startDebt: number;
  debtRate: number;
  bankRate: number;
  capacity: number;
  startDistrict: DistrictId;
  cityNewsChance: number;
  localEventChance: number;
  newsDuration: number;
  streakBonusPerStep: number;
  streakBonusCap: number;
  milestones: number[];
  grades: Grade[];
}

export interface Content {
  goods: GoodDef[];
  districts: DistrictDef[];
  marketEvents: MarketEventDef[];
  config: RunConfig;
}

// ---------- Run state (fully serializable) ----------

export interface Holding {
  qty: number;
  /** total paid for the units currently held */
  cost: number;
}

export interface MarketEffect {
  district: DistrictId;
  good: GoodId;
  mult: number;
  kind: 'spike' | 'crash';
  daysLeft: number;
  text: string;
  /** true when it happened where you are, on arrival */
  local: boolean;
}

export interface RunStats {
  trades: number;
  bestFlip: number;
  bestStreak: number;
  peakWorth: number;
  spikesHit: number;
}

export interface RunState {
  version: 1;
  seed: number;
  mode: 'standard' | 'daily';
  /** internal RNG state, so saves resume deterministically */
  rng: number;
  day: number;
  cash: number;
  bank: number;
  debt: number;
  capacity: number;
  district: DistrictId;
  inventory: Record<GoodId, Holding>;
  /** today's price per district, null = not on offer */
  prices: Record<DistrictId, Record<GoodId, number | null>>;
  /** city-wide drift per good */
  trend: Record<GoodId, number>;
  /** how your own trading has bent each district's prices */
  impact: Record<DistrictId, Record<GoodId, number>>;
  /** price you last saw, for the up/down arrows */
  lastSeen: Record<DistrictId, Record<GoodId, number>>;
  effects: MarketEffect[];
  streak: number;
  milestoneIndex: number;
  over: boolean;
  stats: RunStats;
}

// ---------- Commands and events ----------

export type Command =
  | { type: 'buy'; good: GoodId; qty: number }
  | { type: 'sell'; good: GoodId; qty: number }
  | { type: 'travel'; to: DistrictId }
  | { type: 'repay'; amount: number }
  | { type: 'borrow'; amount: number }
  | { type: 'deposit'; amount: number }
  | { type: 'withdraw'; amount: number }
  | { type: 'endRun' };

export type GameEvent =
  | { type: 'rejected'; reason: string }
  | { type: 'bought'; good: GoodId; qty: number; price: number }
  | { type: 'sold'; good: GoodId; qty: number; price: number; profit: number; bonus: number; streak: number }
  | { type: 'streakBroken'; was: number }
  | { type: 'marketMoved'; good: GoodId; district: DistrictId; direction: 'up' | 'down' }
  | { type: 'dayStarted'; day: number }
  | { type: 'arrived'; district: DistrictId; day: number }
  | { type: 'news'; effect: MarketEffect }
  | { type: 'interest'; debtAdded: number; bankAdded: number }
  | { type: 'finance'; action: 'repay' | 'borrow' | 'deposit' | 'withdraw'; amount: number }
  | { type: 'milestone'; amount: number }
  | { type: 'lastDay' }
  | { type: 'runEnded'; result: RunResult };

export interface RunResult {
  netWorth: number;
  grade: Grade;
  nextGrade: Grade | null;
  stats: RunStats;
  mode: RunState['mode'];
  seed: number;
}
