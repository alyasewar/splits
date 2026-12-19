export type Sport = 'run' | 'ride' | 'walk' | 'hike' | 'swim' | 'strength' | 'yoga' | 'other';

/**
 * Times are "wall clock" milliseconds: read them with the UTC getters and you
 * get the local time the watch showed. That keeps a 6 am run at 6 am whatever
 * time zone the browser happens to be in.
 */
export type Activity = {
  start: number;
  sport: Sport;
  name: string;
  durationS: number;
  distanceM: number;
  kcal?: number;
  avgHr?: number;
  maxHr?: number;
  ascentM?: number;
};

export type Day = {
  date: string; // YYYY-MM-DD
  steps?: number;
  restingHr?: number;
  stress?: number;
  batteryHigh?: number;
};

export type Sleep = {
  date: string; // the morning it ended
  start: number; // wall clock
  end: number;
  deepS?: number;
  lightS?: number;
  remS?: number;
  awakeS?: number;
  score?: number;
};

/** Where one session went: latitude, longitude and height, in order. */
export type Route = {
  name: string;
  sport: Sport;
  start?: number; // wall clock
  durationS?: number;
  points: Array<[number, number, number]>; // height is NaN when the file has none
  distanceM: number;
  ascentM: number;
  highM?: number;
};

export type Dataset = {
  activities: Activity[];
  days: Day[];
  sleeps: Sleep[];
  routes: Route[];
  files: string[];
  sample?: boolean;
};
