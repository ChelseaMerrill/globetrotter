export const MIN_YEAR = 1950;
export const MAX_YEAR = 2100;

/**
 * Year tabs: every year with a trip, every year added with +, and always the
 * current year (so first use has somewhere to land). Ascending, no repeats.
 */
export function navYears(tripYears: number[], extraYears: number[], currentYear: number): number[] {
  return [...new Set([...tripYears, ...extraYears, currentYear])]
    .filter(isValidYear)
    .sort((a, b) => a - b);
}

export function isValidYear(year: number): boolean {
  return Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR;
}

/** Parses a route or form value like "2027"; null if it isn't a usable year. */
export function parseYear(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}$/.test(value.trim())) return null;
  const year = Number(value.trim());
  return isValidYear(year) ? year : null;
}
