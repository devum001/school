import { expect, it } from 'vitest';
import type { HrWorkspace } from '../../services/hrService';
import { staffHoursSummary } from './staffHoursCalculations';
type Day = HrWorkspace['attendance'][number];
const day = (date: string, patch: Partial<Day> = {}): Day => ({
  id: date,
  schoolId: 's',
  staffId: 't',
  revision: 0,
  date,
  status: 'present',
  decision: 'paid',
  unpaidUnits: 0,
  reason: '',
  expectedWorkMinutes: 120,
  workingMinutes: 120,
  scheduleMode: 'flexible',
  hoursDayClosed: true,
  ...patch,
});
const workspace = (attendance: Day[], today = '2026-12-10') =>
  ({ attendance, today }) as HrWorkspace;
it('adds each saved daily target only through today and never offsets another day with extra hours', () => {
  const s = staffHoursSummary(
    workspace([
      day('2026-12-07', { workingMinutes: 100, status: 'short-hours' }),
      day('2026-12-08', { workingMinutes: 140 }),
      day('2026-12-09', { expectedWorkMinutes: 240, workingMinutes: 240 }),
      day('2026-12-11', { expectedWorkMinutes: 240, workingMinutes: 0 }),
      day('2026-12-07', { staffId: 'other', workingMinutes: 999 }),
    ]),
    '2026-12',
    't',
  )!;
  expect(s).toMatchObject({
    expected: 480,
    completed: 480,
    covered: 460,
    extra: 20,
    shortage: 20,
    shortDays: 1,
    planned: 720,
  });
  expect(s.rows).toHaveLength(3);
});
it('keeps unfinished today and missing punches separate from confirmed absence and short hours', () => {
  const s = staffHoursSummary(
    workspace([
      day('2026-12-07', { status: 'absent', workingMinutes: 50 }),
      day('2026-12-08', { status: 'invalid', workingMinutes: 30, missedPunchOut: true }),
      day('2026-12-09', { status: 'half-day', workingMinutes: 100 }),
      day('2026-12-10', { inProgress: true, hoursDayClosed: false, workingMinutes: 60 }),
    ]),
    '2026-12',
    't',
  )!;
  expect(s).toMatchObject({
    expected: 480,
    completed: 190,
    shortage: 140,
    absentDays: 1,
    shortDays: 1,
    reviewDays: 1,
    todayRemaining: 60,
  });
});
it('uses server expectations after full/partial leave, holidays, joining dates and employment changes', () => {
  const s = staffHoursSummary(
    workspace([
      day('2026-12-01', { expectedWorkMinutes: 0, status: 'unmarked', workingMinutes: null }),
      day('2026-12-02', { expectedWorkMinutes: 0, status: 'holiday', workingMinutes: null }),
      day('2026-12-03', { expectedWorkMinutes: 0, status: 'leave', workingMinutes: null }),
      day('2026-12-04', { expectedWorkMinutes: 60, workingMinutes: 60, status: 'half-day' }),
    ]),
    '2026-12',
    't',
  )!;
  expect(s).toMatchObject({ expected: 60, completed: 60, shortage: 0, reviewDays: 0 });
});
it('reflects approved ARS credit and flags pending requests without guessing approval', () => {
  const data = workspace([
    day('2026-12-08', { workingMinutes: 100, creditedMinutes: 100, status: 'half-day' }),
    day('2026-12-09', { status: 'invalid', workingMinutes: null }),
  ]);
  data.attendanceRequests = [
    { staffId: 't', date: '2026-12-09', status: 'pending' },
  ] as HrWorkspace['attendanceRequests'];
  const s = staffHoursSummary(data, '2026-12', 't')!;
  expect(s).toMatchObject({ completed: 100, shortage: 20, arsDays: 1, reviewDays: 1 });
  expect(s.rows[0].arsApproved).toBe(true);
});
it('future months are plans, while past months include all due dates', () => {
  expect(staffHoursSummary(workspace([day('2027-01-04')]), '2027-01', 't')).toMatchObject({
    expected: 0,
    completed: 0,
    planned: 120,
    rows: [],
  });
  expect(staffHoursSummary(workspace([day('2026-11-30')]), '2026-11', 't')).toMatchObject({
    expected: 120,
    through: '2026-11-30',
  });
});
it('today becomes a confirmed shortage when its saved working window closes', () => {
  expect(
    staffHoursSummary(
      workspace([day('2026-12-10', { workingMinutes: 100, status: 'short-hours' })]),
      '2026-12',
      't',
    ),
  ).toMatchObject({ shortage: 20, todayRemaining: 0 });
});
it('does not invent expected hours for regular dates or older API responses', () => {
  expect(
    staffHoursSummary(
      workspace([day('2026-12-09', { expectedWorkMinutes: undefined, scheduleMode: undefined })]),
      '2026-12',
      't',
    ),
  ).toBeNull();
});

it('hides the summary for fixed timings even when the API includes expected hours', () => {
  expect(
    staffHoursSummary(workspace([day('2026-12-09', { scheduleMode: 'fixed' })]), '2026-12', 't'),
  ).toBeNull();
});

it('counts only saved flexible-hour dates in a month when the teacher changes schedule type', () => {
  const s = staffHoursSummary(
    workspace([
      day('2026-12-01', { scheduleMode: undefined, expectedWorkMinutes: 480 }),
      day('2026-12-02', { scheduleMode: 'fixed', expectedWorkMinutes: 240 }),
      day('2026-12-03', { workingMinutes: 100, status: 'short-hours' }),
      day('2026-12-04', { scheduleMode: 'fixed', workingMinutes: 240 }),
    ]),
    '2026-12',
    't',
  );
  expect(s).toMatchObject({ expected: 120, completed: 100, shortage: 20, planned: 120 });
  expect(s?.rows.map((r) => r.date)).toEqual(['2026-12-03']);
});

it('marks an attendance status with missing duration for review instead of inventing a zero-hour short day', () => {
  const s = staffHoursSummary(
    workspace([day('2026-12-09', { status: 'present', workingMinutes: null })]),
    '2026-12',
    't',
  );
  expect(s).toMatchObject({ shortage: 0, reviewDays: 1, expected: 120, completed: 0 });
});

it('adds ten and twenty minute short days and reflects a later admin correction', () => {
  const records = [
    day('2026-12-01', { expectedWorkMinutes: 180, workingMinutes: 170, status: 'short-hours' }),
    day('2026-12-02', { expectedWorkMinutes: 180, workingMinutes: 160, status: 'short-hours' }),
  ];
  expect(staffHoursSummary(workspace(records), '2026-12', 't')).toMatchObject({
    shortage: 30,
    shortDays: 2,
  });
  records[0] = { ...records[0], workingMinutes: 180, status: 'present' };
  expect(staffHoursSummary(workspace(records), '2026-12', 't')).toMatchObject({
    shortage: 20,
    shortDays: 1,
  });
});
