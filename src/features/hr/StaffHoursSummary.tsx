import type { HrWorkspace } from '../../services/hrService';
import { formatCalendarDate } from '../../lib/displayFormat';
import { staffHoursSummary } from './staffHoursCalculations';
import './staff-hours-summary.css';

const duration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours
    ? `${hours} hr${hours === 1 ? '' : 's'}${rest ? ` ${rest} min` : ''}`
    : `${rest} min`;
};
export default function StaffHoursSummary({
  data,
  month,
  staffId,
  selectDate,
}: {
  data: HrWorkspace;
  month: string;
  staffId: string;
  selectDate: (date: string) => void;
}) {
  const summary = staffHoursSummary(data, month, staffId);
  if (!summary) return null;
  const rows = summary.rows.filter((r) => r.state === 'short' || r.state === 'absent');
  return (
    <section className="staff-hours-summary" aria-label="Monthly working hours">
      <div className="staff-hours-heading">
        <h3>Time short this month</h3>
        <span>
          {month > data.today.slice(0, 7)
            ? 'This month has not started yet'
            : `Through ${formatCalendarDate(summary.through)}`}
        </span>
      </div>
      <p className={`staff-hours-total${summary.shortage ? ' has-shortage' : ''}`}>
        <strong>{duration(summary.shortage)}</strong> short
      </p>
      <p className="staff-hours-description">
        {rows.length
          ? `Across ${rows.length} ${rows.length === 1 ? 'day' : 'days'}${summary.absentDays ? `, including ${summary.absentDays} absent ${summary.absentDays === 1 ? 'day' : 'days'}` : ''}.`
          : 'No completed days are short of the required hours.'}{' '}
        Approved leave and days off are excluded.
      </p>
      {rows.length > 0 && (
        <details className="staff-hours-daily" open>
          <summary>Short days · {rows.length}</summary>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Daily short hours">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Required</th>
                  <th>Completed</th>
                  <th>Time short</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.date}>
                    <td>
                      <button
                        type="button"
                        className="staff-hours-date"
                        onClick={() => selectDate(row.date)}
                        aria-label={`View attendance for ${formatCalendarDate(row.date)}`}
                      >
                        {formatCalendarDate(row.date)}
                      </button>
                      {row.state === 'absent' && <small>Absent</small>}
                      {row.arsPending && <small>ARS pending</small>}
                    </td>
                    <td data-label="Required">{duration(row.expected)}</td>
                    <td data-label="Completed">{duration(row.completed)}</td>
                    <td className="staff-hours-short">{duration(row.remaining)} short</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <div className="staff-hours-notes">
        {summary.todayRemaining > 0 && (
          <p>
            Today is still open: {duration(summary.todayRemaining)} left to complete, excluded from
            the total above.
          </p>
        )}
        {summary.reviewDays > 0 && (
          <p role="note">
            {summary.reviewDays} {summary.reviewDays === 1 ? 'day needs' : 'days need'} attendance
            correction before its missing hours can be counted.
          </p>
        )}
        {summary.arsDays > 0 && <p>Pending ARS will update these figures after approval.</p>}
        {summary.extra > 0 && <p>Extra time on another day does not cancel a short day.</p>}
      </div>
    </section>
  );
}
