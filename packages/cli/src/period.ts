export type Granularity = 'monthly' | 'weekly';

/** A reporting period: a Sunday–Saturday week or a calendar month, as ISO dates (UTC). */
export interface Period {
  granularity: Granularity;
  start: string;
  end: string;
}
