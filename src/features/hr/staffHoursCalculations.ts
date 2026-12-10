import type { HrWorkspace } from '../../services/hrService';

export function staffHoursSummary(data: HrWorkspace, month: string, staffId: string) {
  const scheduled = data.attendance.filter(
    (day) =>
      day.staffId === staffId &&
      day.date.startsWith(`${month}-`) &&
      day.scheduleMode === 'flexible' &&
      day.expectedWorkMinutes != null,
  );
  if (!scheduled.length) return null;
  const pendingRequests = new Set(
    (data.attendanceRequests || [])
      .filter((r) => r.staffId === staffId && r.status === 'pending')
      .map((r) => r.date),
  );
  const rows = scheduled
    .filter((day) => day.date <= data.today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => {
      const expected = Math.max(0, day.expectedWorkMinutes || 0);
      const completed = ['absent', 'leave', 'off', 'holiday', 'unmarked', 'pending'].includes(
        day.status,
      )
        ? 0
        : Math.max(0, day.workingMinutes || 0);
      const remaining = Math.max(0, expected - completed);
      const missingPunch =
        day.status === 'invalid' ||
        day.missedPunchOut ||
        (day.workingMinutes == null &&
          !day.inProgress &&
          !['absent', 'pending', 'leave', 'holiday', 'off', 'unmarked'].includes(day.status));
      const review =
        expected > 0 &&
        (missingPunch ||
          day.status === 'unmarked' ||
          day.status === 'review' ||
          (day.status === 'pending' && day.date < data.today));
      const todayPending =
        expected > 0 && day.date === data.today && !day.hoursDayClosed && remaining > 0;
      const state = review
        ? 'review'
        : day.inProgress
          ? 'open'
          : todayPending
            ? 'today'
            : !expected
              ? 'excused'
              : !remaining
                ? 'complete'
                : day.status === 'absent'
                  ? 'absent'
                  : 'short';
      return {
        date: day.date,
        expected,
        completed,
        remaining,
        state,
        status: day.status,
        arsPending: pendingRequests.has(day.date),
        arsApproved: day.creditedMinutes != null,
      };
    });
  const sum = (pick: (row: (typeof rows)[number]) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);
  return {
    rows,
    through:
      month < data.today.slice(0, 7)
        ? `${month}-${new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()}`
        : data.today,
    planned: scheduled.reduce((total, day) => total + (day.expectedWorkMinutes || 0), 0),
    expected: sum((r) => r.expected),
    completed: sum((r) => r.completed),
    covered: sum((r) => Math.min(r.expected, r.completed)),
    extra: sum((r) => Math.max(0, r.completed - r.expected)),
    shortage: sum((r) => (['short', 'absent'].includes(r.state) ? r.remaining : 0)),
    shortDays: rows.filter((r) => r.state === 'short').length,
    absentDays: rows.filter((r) => r.state === 'absent').length,
    reviewDays: rows.filter((r) => r.state === 'review').length,
    todayRemaining: sum((r) => (['today', 'open'].includes(r.state) ? r.remaining : 0)),
    arsDays: rows.filter((r) => r.arsPending).length,
  };
}
