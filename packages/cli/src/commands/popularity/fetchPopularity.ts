import type { AppleAdsApi, PopularityRow } from '../../appleAds/appleAdsApi.js';
import {
  type PopularityGenre,
  toApiPopularityGenre,
} from '../../genres/popularityGenres.js';
import type { SourceResult } from '../../http/sourceResult.js';
import type { Period } from '../../period.js';

/** Terms per request: Apple doesn't document how many one `IN` filter takes. */
export const TERMS_PER_REQUEST = 100;
export const PAGE_SIZE = 5000;

const METRIC_FIELDS = [
  'rankInGenre',
  'searchPopularityInGenre',
  'searchPopularity1to100',
  'searchPopularity1to5',
];

const apiGranularity = {
  monthly: 'MONTHLY',
  weekly: 'WEEKLY_SUN_SAT',
} as const;

export interface FetchCountryProps {
  adAccountId: number;
  api: AppleAdsApi;
  country: string;
  genre: PopularityGenre;
  periods: readonly Period[];
  /** Only these terms, lowercase; every term in the genre when undefined. */
  terms?: readonly string[];
}

interface QueryBodyProps extends Omit<
  FetchCountryProps,
  'adAccountId' | 'api' | 'terms'
> {
  offset: number;
  terms: readonly string[] | undefined;
}

const toQueryBody = ({
  country,
  genre,
  offset,
  periods,
  terms,
}: QueryBodyProps): object => {
  const [first] = periods;
  const last = periods.at(-1);
  return {
    fields: METRIC_FIELDS,
    filters: [
      {
        field: 'countryOrRegion',
        operator: 'EQUALS',
        value: country.toUpperCase(),
      },
      {
        field: 'genre',
        operator: 'EQUALS',
        value: toApiPopularityGenre(genre),
      },
      ...(terms === undefined
        ? []
        : [{ field: 'searchTerm', operator: 'IN', value: terms }]),
    ],
    pagination: { offset, pageSize: PAGE_SIZE },
    timeRange: {
      end: last?.end,
      granularity: apiGranularity[first?.granularity ?? 'weekly'],
      start: first?.start,
      timeZone: 'UTC',
    },
  };
};

const chunk = <Item>(items: readonly Item[], size: number): Item[][] => {
  const chunks: Item[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

const fetchAllPages = async (
  props: FetchCountryProps,
  terms: readonly string[] | undefined,
): Promise<SourceResult<PopularityRow[]>> => {
  const rows: PopularityRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await props.api.queryPopularity({
      adAccountId: props.adAccountId,
      body: toQueryBody({ ...props, offset, terms }),
    });
    if (page.status === 'error') {
      return page;
    }
    rows.push(...page.value);
    if (page.value.length < PAGE_SIZE) {
      return { status: 'success', value: rows };
    }
  }
};

/**
 * Every popularity row for one country, genre and range of periods: the given terms in batches, or the whole
 * genre, following pages. The first failed request fails the country.
 */
export const fetchCountryRows = async (
  props: FetchCountryProps,
): Promise<SourceResult<PopularityRow[]>> => {
  const batches =
    props.terms === undefined
      ? [undefined]
      : chunk(props.terms, TERMS_PER_REQUEST);
  const rows: PopularityRow[] = [];
  for (const terms of batches) {
    const batch = await fetchAllPages(props, terms);
    if (batch.status === 'error') {
      return batch;
    }
    rows.push(...batch.value);
  }
  return { status: 'success', value: rows };
};

const DAY_MS = 86_400_000;
const DAYS_PER_WEEK = 7;

const addDays = (isoDate: string, days: number): string =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

export interface PeriodRow {
  period: Period;
  row: PopularityRow;
}

/**
 * How many days a weekly row's `week` lies after the week's Sunday. Apple's docs say both 0 (the Sunday that
 * starts the week) and 7 (the Sunday after it ends). One response uses one convention: a `week` equal to the
 * first period's start can only mean 0, one a week past the last period can only mean 7, and with neither the
 * field reference's 7 is assumed.
 */
const weekOffsetDays = (
  rows: readonly PopularityRow[],
  periods: readonly Period[],
): number => {
  const weeks = new Set(rows.map((row) => row.week));
  const first = periods[0];
  const last = periods.at(-1);
  if (last && weeks.has(addDays(last.start, DAYS_PER_WEEK))) {
    return DAYS_PER_WEEK;
  }
  return first && weeks.has(first.start) ? 0 : DAYS_PER_WEEK;
};

/** Pairs each row with the requested period it belongs to, dropping rows outside them. */
export const assignPeriods = (
  rows: readonly PopularityRow[],
  periods: readonly Period[],
): PeriodRow[] => {
  const offset = weekOffsetDays(rows, periods);
  const periodOf = (row: PopularityRow): Period | undefined => {
    const { month, week } = row;
    if (week) {
      return periods.find((period) => addDays(period.start, offset) === week);
    }
    return month
      ? periods.find((period) => period.start.slice(0, 7) === month.slice(0, 7))
      : undefined;
  };
  return rows.flatMap((row) => {
    const period = periodOf(row);
    return period ? [{ period, row }] : [];
  });
};
