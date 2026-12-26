import { expect, it } from 'vitest';
import { calendarDateRange, getCalendarWeekMonday, shiftCalendarDate } from './dates';

it('keeps calendar dates aligned without timezone shifts across week navigation', () => {
  expect(getCalendarWeekMonday('2026-12-26')).toBe('2026-12-21');
  expect(getCalendarWeekMonday('2026-12-21')).toBe('2026-12-21');
  expect(getCalendarWeekMonday('2026-12-27')).toBe('2026-12-21');
  expect(getCalendarWeekMonday('2026-12-28')).toBe('2026-12-28');

  const week = Array.from({ length: 7 }, (_, i) => shiftCalendarDate('2026-12-21', i));
  expect(week).toEqual([
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ]);
  expect(shiftCalendarDate('2026-12-21', -7)).toBe('2026-12-14');
  expect(shiftCalendarDate('2026-12-21', 7)).toBe('2026-12-28');
  expect(calendarDateRange('2026-12-24', '2026-12-26')).toEqual([
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
  ]);
});
