export type Domain = 'sleep' | 'recovery' | 'heart' | 'training' | 'stress';
export type MetricKey = 'sleepScore' | 'sleepHours' | 'hrv' | 'restingHr' | 'bodyBattery' | 'stress' | 'trainingLoad' | 'distanceKm';
export type ActivityType = 'Run' | 'Ride' | 'Strength' | 'Walk' | 'Swim' | 'Other';

export type HealthRecord = {
  id: string;
  timestamp: string;
  date: string;
  type: ActivityType;
  title: string;
  durationMin: number;
  distanceKm: number;
  paceSecPerKm?: number;
  powerW?: number;
  avgHr?: number;
  restingHr?: number;
  hrv?: number;
  sleepScore?: number;
  sleepHours?: number;
  remHours?: number;
  deepHours?: number;
  coreHours?: number;
  awakenings?: number;
  heartRateDip?: number;
  bodyBattery?: number;
  stress?: number;
  trainingLoad?: number;
  calories?: number;
  elevationM?: number;
  sourceFile?: string;
  sourceRow?: number;
  kind: 'activity' | 'health';
};

export type DataQuality = {
  sourceFiles: string[];
  rawRows: number;
  normalizedRows: number;
  duplicateRows: number;
  dateStart?: string;
  dateEnd?: string;
  coverage: Partial<Record<MetricKey, number>>;
  warnings: string[];
};

export type NormalizedData = { records: HealthRecord[]; quality: DataQuality; isDemo?: boolean };

export type FilterState = {
  start: string;
  end: string;
  compare: 'previous' | 'none';
  domains: Domain[];
  activityTypes: ActivityType[];
  metric: MetricKey;
  smoothing: 'raw' | '7d' | '28d';
  personalBaseline: boolean;
  showMissing: boolean;
};

export type Insight = {
  id: string;
  domain: Domain;
  title: string;
  detail: string;
  evidence: string;
  status: 'positive' | 'watch' | 'neutral';
  coverage: string;
};

export type SavedView = { id: string; name: string; filters: FilterState; savedAt: string };
