import { expect, test } from 'vitest';
import { customScheduleOn, scheduleDraft, teacherScheduleSchema } from './teacherScheduleTypes';
import { attendanceLabel, canRequestArs } from '../features/hr/attendanceCalendarModel';
import type { HrWorkspace } from './hrService';
import { matchesStaffAttendance } from '../lib/staffAttendanceSummary';
test('manual correction uses the date-specific schedule and prefers recorded daily rules', () => {
  const fixed = teacherScheduleSchema.parse({
    effectiveFrom: '2026-12-01',
    mode: 'fixed',
    days: [{ weekday: 3, requiredMinutes: 240, start: '12:00', end: '16:00', lateAfter: '12:15' }],
  });
  const history = [fixed, { effectiveFrom: '2026-12-10', mode: 'regular' as const, days: [] }];
  expect(customScheduleOn(history, '2026-12-09')).toMatchObject({
    start: '12:00',
    requiredMinutes: 240,
  });
  expect(customScheduleOn(history, '2026-12-10')).toBeUndefined();
  expect(customScheduleOn(history, '2026-11-30')).toBeUndefined();
  expect(
    customScheduleOn(history, '2026-12-09', {
      scheduleMode: 'flexible',
      requiredMinutes: 120,
      timezone: 'UTC',
      start: '00:00',
      end: '23:59',
      lateAfter: '23:59',
    }),
  ).toMatchObject({ scheduleMode: 'flexible', requiredMinutes: 120 });
});
test('new teachers default to regular; editing keeps future changes and never backdates', () => {
  expect(scheduleDraft(undefined, '2026-12-09', false)).toMatchObject({
    mode: 'regular',
    effectiveFrom: '2026-12-09',
  });
  expect(scheduleDraft(undefined, '2026-12-09', true).effectiveFrom).toBe('2026-12-10');
  const schedule = teacherScheduleSchema.parse({
    mode: 'flexible',
    effectiveFrom: '2027-01-01',
    days: [{ weekday: 1, requiredMinutes: 120, start: '00:00', end: '23:59' }],
  });
  const draft = scheduleDraft([schedule], '2026-12-09', true);
  expect(draft.effectiveFrom).toBe('2027-01-01');
  draft.days[0].requiredMinutes = 240;
  expect(schedule.days[0].requiredMinutes).toBe(120);
});
test('custom days off and hours use server attendance instead of the school weekly calendar', () => {
  const settings = {
    workingDays: [1, 2, 3, 4, 5],
    holidays: [],
  } as unknown as HrWorkspace['settings'];
  const record = {
    date: '2026-12-13',
    status: 'pending',
    scheduleMode: 'flexible',
    requiredMinutes: 120,
  } as HrWorkspace['attendance'][number];
  expect(attendanceLabel(record.date, record.date, record, [], settings)).toBe('pending');
  record.status = 'short-hours';
  expect(attendanceLabel(record.date, record.date, record, [], settings)).toBe('short-hours');
  expect(canRequestArs(record, record.date, [], [])).toBe(true);
  expect(canRequestArs({ ...record, inProgress: true }, record.date, [], [])).toBe(false);
  expect(matchesStaffAttendance('short-hours', 'present')).toBe(true);
  expect(matchesStaffAttendance('short-hours', 'half-day')).toBe(false);
});
