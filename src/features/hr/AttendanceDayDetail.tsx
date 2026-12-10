import { Clock3, LogIn, LogOut } from 'lucide-react';
import { formatCalendarDate, titleCase } from '../../lib/displayFormat';
import type { HrWorkspace } from '../../services/hrService';
import { shortHoursLabel } from './attendanceCalendarModel';
import { hoursText } from '../../services/teacherScheduleTypes';

export type AttendanceDay = Partial<HrWorkspace['attendance'][number]> & { date: string };

function attendanceTime(value?: string, timezone?: string) {
  return value
    ? new Intl.DateTimeFormat('en-IN', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(value))
    : 'Not available';
}

export default function AttendanceDayDetail({
  date,
  day,
  status,
  timezone,
  pending,
  holidayName,
}: {
  date: string;
  day?: Partial<HrWorkspace['attendance'][number]> | undefined;
  status: string;
  timezone?: string;
  ars?: boolean;
  pending?: boolean;
  holidayName?: string;
}) {
  const resolvedHolidayTitle = holidayName;
  const isHoliday =
    status === 'holiday' ||
    Boolean(resolvedHolidayTitle && status !== 'present' && status !== 'late');

  const minutes =
    day?.workingMinutes ??
    (day?.punchIn && day.punchOut
      ? Math.floor((Date.parse(day.punchOut) - Date.parse(day.punchIn)) / 60000)
      : null);

  const displayStatus = isHoliday
    ? 'Holiday'
    : status === 'off'
      ? 'Weekly holiday'
      : status === 'half-day-leave'
        ? 'Half day'
        : status;

  return (
    <section className="attendance-day-card" aria-label="Selected day details">
      <div className="attendance-day-card-heading">
        <div>
          <span className="attendance-day-card-subtitle">Attendance details</span>
          <h3>{formatCalendarDate(date)}</h3>
        </div>
        <span className={`attendance-day-pill hr-day-status-${status}`}>
          {titleCase(displayStatus)}
        </span>
      </div>

      {isHoliday ? (
        <div className="attendance-day-holiday-box">
          <strong className="attendance-day-holiday-title">
            {resolvedHolidayTitle || 'School Holiday'}
          </strong>
        </div>
      ) : status === 'off' && !day?.punchIn ? (
        <div className="attendance-day-holiday-box weekly-off-box">
          <strong className="attendance-day-holiday-title">Weekly Off</strong>
        </div>
      ) : (
        <>
          <div className="attendance-day-timeline">
            <div className="attendance-timeline-item">
              <div className="attendance-timeline-point">
                <LogIn size={15} />
              </div>
              <div className="attendance-timeline-content">
                <span className="attendance-timeline-label">Punch In</span>
                <strong>{attendanceTime(day?.punchIn, timezone)}</strong>
              </div>
            </div>
            <div className="attendance-timeline-line" />
            <div className="attendance-timeline-item">
              <div className="attendance-timeline-point">
                <LogOut size={15} />
              </div>
              <div className="attendance-timeline-content">
                <span className="attendance-timeline-label">Punch Out</span>
                <strong>{attendanceTime(day?.punchOut, timezone)}</strong>
              </div>
            </div>
          </div>

          {day?.requiredMinutes != null && (
            <p className="panel-note">
              {hoursText(minutes || 0)} / {hoursText(day.requiredMinutes)} completed
              {day.inProgress ? ' · Session in progress' : ''}
              {day.creditedMinutes != null ? ' · Approved through ARS' : ''}
            </p>
          )}
          {shortHoursLabel(day) && (
            <p className="attendance-shortfall" role="note">
              {shortHoursLabel(day)} of the required working hours.
            </p>
          )}
          {day?.late && status !== 'late' && (
            <p className="panel-note">
              Late arrival{day.lateMinutes ? ` · ${day.lateMinutes} min late` : ''}
            </p>
          )}
          {day?.attendanceExplanation && <p className="panel-note">{day.attendanceExplanation}</p>}
          {day?.sessions && day.sessions.length > 1 && (
            <ul>
              {day.sessions.map((s, i) => (
                <li key={s.in}>
                  Session {i + 1}: {attendanceTime(s.in, timezone)} –{' '}
                  {s.out ? attendanceTime(s.out, timezone) : 'In progress'}
                </li>
              ))}
            </ul>
          )}
          <div className="attendance-day-duration">
            <Clock3 size={18} />
            <div>
              <span>{day?.attendanceSource ? 'Approved working hours' : 'Working hours'}</span>
              <strong>
                {minutes === null
                  ? 'Not available'
                  : `${Math.floor(minutes / 60)}h ${minutes % 60}m`}
              </strong>
            </div>
          </div>
        </>
      )}

      {day?.attendanceSource && !isHoliday && status !== 'off' && (
        <p className="attendance-day-source">
          {day.attendanceSource === 'ars'
            ? 'Updated through an approved ARS.'
            : 'Times corrected by your administrator.'}
        </p>
      )}
      {pending && <p className="ars-pending-note">ARS pending · awaiting administrator approval</p>}
    </section>
  );
}
