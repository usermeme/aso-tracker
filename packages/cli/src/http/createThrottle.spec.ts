import { describe, expect, it, vi } from 'vitest';

import { createThrottle } from './createThrottle.js';

describe('createThrottle', () => {
  it('lets the first call through and spaces the following ones', async () => {
    let currentTime = 10_000;
    const sleep = vi.fn((milliseconds: number) => {
      currentTime += milliseconds;
      return Promise.resolve();
    });
    const waitForSlot = createThrottle({
      intervalMs: 3000,
      now: () => currentTime,
      sleep,
    });

    await waitForSlot();
    currentTime += 1000;
    await waitForSlot();
    await waitForSlot();
    currentTime += 10_000;
    await waitForSlot();

    expect(sleep.mock.calls).toEqual([[2000], [3000]]);
  });
});
