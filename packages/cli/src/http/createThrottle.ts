import type { Sleep } from './requestJson.js';

interface CreateThrottleProps {
  intervalMs: number;
  now: () => number;
  sleep: Sleep;
}

/** Returns a function that resolves once at least `intervalMs` has passed since the previous call's slot. */
export const createThrottle = ({
  intervalMs,
  now,
  sleep,
}: CreateThrottleProps): (() => Promise<void>) => {
  let nextSlotAt = Number.NEGATIVE_INFINITY;
  return async () => {
    const currentTime = now();
    const slotAt = Math.max(currentTime, nextSlotAt);
    nextSlotAt = slotAt + intervalMs;
    if (slotAt > currentTime) {
      await sleep(slotAt - currentTime);
    }
  };
};
