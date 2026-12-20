import { CliError } from '../errors/cliError.js';
import type { Granularity, Period } from '../period.js';

const DAY_MS = 86_400_000;
const DAYS_PER_WEEK = 7;
const SATURDAY = 6;
const MONDAY = 1;
const WEEKLY_PUBLISH_HOUR_UTC = 7;
const MONTHLY_AVAILABLE_DAY = 6;
export const WEEKS_KEPT = 65;
export const MONTHS_KEPT = 15;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;

const toIsoDate = (date: Date): string => date.toISOString().slice(0, 10);

const addDays = (date: Date, days: number): Date =>
  new Date(date.getTime() + days * DAY_MS);

const startOfUtcDay = (date: Date): Date =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );

const weekContaining = (date: Date): Period => {
  const sunday = addDays(startOfUtcDay(date), -date.getUTCDay());
  return {
    granularity: 'weekly',
    start: toIsoDate(sunday),
    end: toIsoDate(addDays(sunday, SATURDAY)),
  };
};

const monthContaining = (date: Date): Period => {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return {
    granularity: 'monthly',
    start: toIsoDate(new Date(Date.UTC(year, month, 1))),
    end: toIsoDate(new Date(Date.UTC(year, month + 1, 0))),
  };
};

/** The week (Sunday–Saturday) or calendar month that contains the date, in UTC. */
export const periodContaining = (
  date: Date,
  granularity: Granularity,
): Period =>
  granularity === 'weekly' ? weekContaining(date) : monthContaining(date);

const previousPeriod = (period: Period): Period =>
  periodContaining(addDays(new Date(period.start), -1), period.granularity);

const nextPeriod = (period: Period): Period =>
  periodContaining(addDays(new Date(period.end), 1), period.granularity);

/**
 * The newest period Apple has published: a week on the following Monday at 07:00 UTC, a month from the 6th of
 * the next month (Apple says the 5th, with no time).
 */
export const latestAvailablePeriod = (
  now: Date,
  granularity: Granularity,
): Period => {
  if (granularity === 'monthly') {
    const published = now.getUTCDate() >= MONTHLY_AVAILABLE_DAY;
    const current = monthContaining(now);
    return published
      ? previousPeriod(current)
      : previousPeriod(previousPeriod(current));
  }
  const daysSinceMonday =
    (now.getUTCDay() - MONDAY + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const monday = addDays(startOfUtcDay(now), -daysSinceMonday);
  const publishedThisWeek =
    now.getTime() >= monday.getTime() + WEEKLY_PUBLISH_HOUR_UTC * 3_600_000;
  const publishMonday = publishedThisWeek
    ? monday
    : addDays(monday, -DAYS_PER_WEEK);
  return weekContaining(addDays(publishMonday, -2));
};

/** The oldest period Apple still keeps: 65 weeks or 15 months, counting the latest. */
export const oldestAvailablePeriod = (latest: Period): Period => {
  const kept = latest.granularity === 'weekly' ? WEEKS_KEPT : MONTHS_KEPT;
  let oldest = latest;
  for (let step = 1; step < kept; step++) {
    oldest = previousPeriod(oldest);
  }
  return oldest;
};

const isRealIsoDate = (text: string, date: Date): boolean =>
  ISO_DATE.test(text) &&
  !Number.isNaN(date.getTime()) &&
  toIsoDate(date) === text;

/** Parses `--from` or `--to`: an ISO date, or for monthly also `YYYY-MM`. Throws `invalid_argument`. */
export const parsePeriodDate = (
  value: string,
  granularity: Granularity,
): Date => {
  const text =
    granularity === 'monthly' && ISO_MONTH.test(value) ? `${value}-01` : value;
  const date = new Date(`${text}T00:00:00Z`);
  if (!isRealIsoDate(text, date)) {
    const formats =
      granularity === 'monthly' ? 'YYYY-MM-DD or YYYY-MM' : 'YYYY-MM-DD';
    throw new CliError(
      'invalid_argument',
      `expected a date as ${formats}, got "${value}"`,
    );
  }
  return date;
};

interface ListPeriodsProps {
  from?: string;
  granularity: Granularity;
  now: Date;
  to?: string;
}

const describe = (period: Period): string =>
  period.granularity === 'weekly'
    ? `the week of ${period.start} to ${period.end}`
    : period.start.slice(0, 7);

const checkAvailable = (first: Period, last: Period, now: Date): void => {
  const latest = latestAvailablePeriod(now, first.granularity);
  if (last.start > latest.start) {
    throw new CliError(
      'invalid_argument',
      `${describe(last)} is not published yet; the latest available is ${describe(latest)}`,
    );
  }
  const oldest = oldestAvailablePeriod(latest);
  if (first.start < oldest.start) {
    throw new CliError(
      'invalid_argument',
      `${describe(first)} is older than Apple keeps; the oldest available is ${describe(oldest)}`,
    );
  }
};

const snapOr = (
  text: string | undefined,
  granularity: Granularity,
  fallback: () => Period,
): Period =>
  text === undefined
    ? fallback()
    : periodContaining(parsePeriodDate(text, granularity), granularity);

/**
 * The periods from `--from` to `--to`, each date snapped to its period. With neither, the latest available
 * period; with one, that period alone. Throws `invalid_argument` for a reversed, unpublished or expired range.
 */
export const listPeriods = ({
  from,
  granularity,
  now,
  to,
}: ListPeriodsProps): Period[] => {
  const fromText = from ?? to;
  const toText = to ?? from;
  const first = snapOr(fromText, granularity, () =>
    latestAvailablePeriod(now, granularity),
  );
  const last = snapOr(toText, granularity, () => first);
  if (first.start > last.start) {
    throw new CliError(
      'invalid_argument',
      `--from (${String(fromText)}) is after --to (${String(toText)})`,
    );
  }
  checkAvailable(first, last, now);
  const periods = [first];
  for (let period = first; period.start < last.start;) {
    period = nextPeriod(period);
    periods.push(period);
  }
  return periods;
};
