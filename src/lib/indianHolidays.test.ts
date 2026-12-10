import { afterEach, expect, it, vi } from 'vitest';
import { isDateHoliday } from './indianHolidays';
afterEach(() => vi.unstubAllGlobals());
it('does not resurrect a removed holiday or leak another school’s browser-local holidays', () => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) =>
      key === 'schoolwell_holidays' ? '["2026-12-24"]' : '{"2026-12-24":"Other school"}',
  });
  expect(isDateHoliday('2026-12-24', [])).toEqual({ isHoliday: false });
  expect(
    isDateHoliday('2026-12-24', ['2026-12-24'], { '2026-12-24': 'School vacation' }),
  ).toMatchObject({ isHoliday: true, reason: 'School vacation' });
});
it('reads shared dates and titles in a browser without local storage', () => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  expect(
    isDateHoliday('2026-12-24', ['2026-12-24'], { '2026-12-24': 'School vacation' }),
  ).toMatchObject({ isHoliday: true, reason: 'School vacation' });
});
