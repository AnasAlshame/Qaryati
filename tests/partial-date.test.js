const { daysInMonth, isEndBeforeStart, isInFuture } = require('../src/utils/partial-date');

describe('partial date helpers', () => {
  it('handles leap years, including BCE years without a year 0', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(-1, 2)).toBe(29); // 1 BCE = astronomical year 0
    expect(daysInMonth(1948, 4)).toBe(30);
  });

  it('compares end and start only at their shared precision', () => {
    expect(isEndBeforeStart({ year: 1950 }, { year: 1948 })).toBe(true);
    expect(isEndBeforeStart({ year: 1948, month: 5 }, { year: 1948 })).toBe(false);
    expect(isEndBeforeStart({ year: 1948, month: 5 }, { year: 1948, month: 4 })).toBe(true);
    expect(
      isEndBeforeStart({ year: 1948, month: 5, day: 15 }, { year: 1948, month: 5, day: 14 }),
    ).toBe(true);
  });

  it('detects future dates at the provided precision', () => {
    const today = new Date('2026-11-24T12:00:00.000Z');
    expect(isInFuture({ year: 2027 }, today)).toBe(true);
    expect(isInFuture({ year: 2026 }, today)).toBe(false);
    expect(isInFuture({ year: 2026, month: 12 }, today)).toBe(true);
    expect(isInFuture({ year: 2026, month: 11, day: 25 }, today)).toBe(true);
    expect(isInFuture({ year: 2026, month: 11, day: 24 }, today)).toBe(false);
  });
});
