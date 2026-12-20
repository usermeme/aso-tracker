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

const POSITIVE_WHOLE_NUMBER = /^[1-9]\d*$/;

/** Commander parser for a variadic list of App Store ids. */
export const collectAppIds = (
  value: string,
  previous: number[] | undefined,
): number[] => {
  if (!POSITIVE_WHOLE_NUMBER.test(value)) {
    throw new InvalidArgumentError(`"${value}" is not an App Store id`);
  }
  return [...(previous ?? []), Number(value)];
};

/** Commander parser for an id flag: trims it and rejects an empty value. */
export const nonEmptyText = (value: string): string => {
  const trimmed = value.trim();
  if (trimmed === '') {
    throw new InvalidArgumentError('expected a non-empty value');
  }
  return trimmed;
};

/** Commander parser for `--ad-account-id`: a positive whole number, or `auto` to remove the saved one. */
export const parseAdAccountId = (value: string): number | 'auto' => {
  if (value === 'auto') {
    return 'auto';
  }
  const parsed = Number(value);
  if (!POSITIVE_WHOLE_NUMBER.test(value) || !Number.isSafeInteger(parsed)) {
    throw new InvalidArgumentError('expected an ad account id or "auto"');
  }
  return parsed;
};
