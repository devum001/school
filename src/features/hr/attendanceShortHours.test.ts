import { describe, expect, it } from 'vitest';
import { shortHoursLabel } from './attendanceCalendarModel';
describe('short hours calendar label', () => {
  it('shows exact shortfall alongside short-hours, half-day or late attendance', () => {
    for (const status of ['short-hours', 'half-day', 'late'] as const)
      expect(shortHoursLabel({ status, requiredMinutes: 240, workingMinutes: 220 })).toBe(
        '20 min short',
      );
    expect(shortHoursLabel({ status: 'short-hours', shortMinutes: 80 })).toBe('1h 20m short');
  });
  it('does not label open, invalid, absent or complete days short', () => {
    expect(shortHoursLabel({ status: 'present', shortMinutes: 20, inProgress: true })).toBe('');
    expect(shortHoursLabel({ status: 'invalid', shortMinutes: 20 })).toBe('');
    expect(shortHoursLabel({ status: 'absent', requiredMinutes: 240, workingMinutes: 0 })).toBe('');
    expect(shortHoursLabel({ status: 'present', requiredMinutes: 240, workingMinutes: 240 })).toBe(
      '',
    );
  });
});
