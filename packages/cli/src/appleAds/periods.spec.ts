import { describe, expect, it } from 'vitest';

import {
  latestAvailablePeriod,
  listPeriods,
  oldestAvailablePeriod,
  periodContaining,
} from './periods.js';

const at = (iso: string) => new Date(iso);
const SUNDAY_NOW = at('2026-12-20T10:00:00Z');

const week = (start: string, end: string) => ({
  granularity: 'weekly',
  start,
  end,
});

describe('periodContaining', () => {
  it('snaps a date to its Sunday–Saturday week', () => {
    expect(periodContaining(at('2026-12-09T00:00:00Z'), 'weekly')).toEqual(
      week('2026-12-06', '2026-12-12'),
    );
  });

  it('snaps a date to its calendar month', () => {
    expect(periodContaining(at('2024-02-15T00:00:00Z'), 'monthly')).toEqual({
      granularity: 'monthly',
      start: '2024-02-01',
      end: '2024-02-29',
    });
  });
});

describe('latestAvailablePeriod', () => {
  it('is last week on a Sunday', () => {
    expect(latestAvailablePeriod(SUNDAY_NOW, 'weekly')).toEqual(
      week('2026-12-06', '2026-12-12'),
    );
  });

  it('waits for Monday 07:00 UTC before the week that just ended', () => {
    expect(latestAvailablePeriod(at('2026-12-21T06:59:00Z'), 'weekly')).toEqual(
      week('2026-12-06', '2026-12-12'),
    );
    expect(latestAvailablePeriod(at('2026-12-21T07:00:00Z'), 'weekly')).toEqual(
      week('2026-12-13', '2026-12-19'),
    );
  });

  it('waits for the 6th before last month', () => {
    expect(
      latestAvailablePeriod(at('2026-12-05T23:00:00Z'), 'monthly').start,
    ).toBe('2026-10-01');
    expect(
      latestAvailablePeriod(at('2026-12-06T00:00:00Z'), 'monthly').start,
    ).toBe('2026-11-01');
  });
});

describe('oldestAvailablePeriod', () => {
  it('keeps 65 weeks', () => {
    const latest = latestAvailablePeriod(SUNDAY_NOW, 'weekly');
    expect(oldestAvailablePeriod(latest)).toEqual(
      week('2025-09-14', '2025-09-20'),
    );
  });

  it('keeps 15 months', () => {
    const latest = latestAvailablePeriod(SUNDAY_NOW, 'monthly');
    expect(oldestAvailablePeriod(latest).start).toBe('2025-09-01');
  });
});

describe('listPeriods', () => {
  it('defaults to the latest available period', () => {
    expect(listPeriods({ granularity: 'weekly', now: SUNDAY_NOW })).toEqual([
      week('2026-12-06', '2026-12-12'),
    ]);
  });

  it('lists every period from --from to --to', () => {
    expect(
      listPeriods({
        from: '2026-11-25',
        granularity: 'weekly',
        now: SUNDAY_NOW,
        to: '2026-12-08',
      }),
    ).toEqual([
      week('2026-11-22', '2026-11-28'),
      week('2026-11-29', '2026-12-05'),
      week('2026-12-06', '2026-12-12'),
    ]);
  });

  it('uses the --to period alone when only --to is given', () => {
    expect(
      listPeriods({ granularity: 'monthly', now: SUNDAY_NOW, to: '2026-10' }),
    ).toEqual([
      { granularity: 'monthly', start: '2026-10-01', end: '2026-10-31' },
    ]);
  });

  it.each([
    [{ from: '2026-12-08', to: '2026-11-01' }, 'is after --to'],
    [{ from: '2026-12-14' }, 'not published yet'],
    [{ from: '2025-01-01' }, 'older than Apple keeps'],
    [{ from: '2026-13-01' }, 'expected a date'],
    [{ from: 'last week' }, 'expected a date'],
  ])('rejects %o', (range, message) => {
    expect(() =>
      listPeriods({ ...range, granularity: 'weekly', now: SUNDAY_NOW }),
    ).toThrow(message);
  });
});
