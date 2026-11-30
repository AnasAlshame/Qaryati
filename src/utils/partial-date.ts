import type { PartialDate } from '../interfaces/history.interface';

/**
 * Historical dates use the proleptic Gregorian calendar with signed years:
 * 1948 = 1948 CE, -1 = 1 BCE. There is no year 0.
 */
const toAstronomicalYear = (year: number) => (year < 0 ? year + 1 : year);

const isLeapYear = (year: number) => {
  const y = toAstronomicalYear(year);
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
};

export const daysInMonth = (year: number, month: number): number => {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
};

/** Compares two partial dates only at the precision both of them share. */
export const isEndBeforeStart = (start: PartialDate, end: PartialDate): boolean => {
  if (end.year !== start.year) return end.year < start.year;
  if (end.month === undefined || start.month === undefined) return false;
  if (end.month !== start.month) return end.month < start.month;
  if (end.day === undefined || start.day === undefined) return false;
  return end.day < start.day;
};

/** True when the date lies after `today` at the precision the date provides. */
export const isInFuture = (date: PartialDate, today = new Date()): boolean => {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth() + 1;
  const day = today.getUTCDate();
  if (date.year !== year) return date.year > year;
  if (date.month === undefined) return false;
  if (date.month !== month) return date.month > month;
  if (date.day === undefined) return false;
  return date.day > day;
};
