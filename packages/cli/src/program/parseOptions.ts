import { InvalidArgumentError } from 'commander';

interface IntegerRange {
  max: number;
  min: number;
}

/** Builds a commander parser that accepts a whole number within the range. */
export const integerInRange =
  ({ max, min }: IntegerRange) =>
  (value: string): number => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
      throw new InvalidArgumentError(
        `expected a whole number from ${min} to ${max}`,
      );
    }
    return parsed;
  };

const APP_ID = /^[1-9]\d*$/;

/** Commander parser for a variadic list of App Store ids. */
export const collectAppIds = (
  value: string,
  previous: number[] | undefined,
): number[] => {
  if (!APP_ID.test(value)) {
    throw new InvalidArgumentError(`"${value}" is not an App Store id`);
  }
  return [...(previous ?? []), Number(value)];
};
