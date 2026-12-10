import { hoursText } from '../../services/teacherScheduleTypes';
import { useState } from 'react';
import { Clock } from 'lucide-react';
import { Button, Badge } from '../../components/ui/Primitives';
import SectionNavigation from '../../components/shared/SectionNavigation';
import { HrForm, TextField } from './HrForms';
import type { AttendanceRequest } from '../../services/attendanceTypes';
import type { HrAdapter, HrStaff } from '../../services/hrService';
import { formatCalendarDate, titleCase } from '../../lib/displayFormat';
import './staff-attendance.css';
const periodLabel = (period: string) =>
  ({
    'full-day': 'Full day',
    'first-half': 'Half day · first half',
    'second-half': 'Half day · second half',
  })[period] ?? titleCase(period);
const outcome = (r: AttendanceRequest) =>
  r.requestedMinutes != null
    ? `${hoursText(r.requestedMinutes)}${r.requestedPeriod && r.requestedPeriod !== 'full-day' ? ` · ${periodLabel(r.requestedPeriod)}` : ''}`
    : periodLabel(
        r.requestedPeriod ?? (r.requestedStatus === 'present' ? 'full-day' : 'first-half'),
      );
const acceptedOutcome = (r: AttendanceRequest) =>
  r.acceptedMinutes != null
    ? `${hoursText(r.acceptedMinutes)} · ${r.acceptedStatus === 'half-day' ? 'Half day' : r.acceptedStatus === 'short-hours' ? 'Short hours' : 'Full day'}`
    : r.acceptedPeriod
      ? periodLabel(r.acceptedPeriod)
      : r.acceptedStatus === 'half-day'
        ? 'Half day'
        : r.acceptedStatus === 'present'
          ? 'Full day'
          : 'Attendance approved';
export default function AttendanceRequests({
  requests,
  staff = [],
  self,
  canReview = true,
  adapter,
  saved,
  hideHeading = false,
}: {
  requests: AttendanceRequest[];
  staff?: HrStaff[];
  self: boolean;
  canReview?: boolean;
  adapter: HrAdapter;
  saved: () => void;
  today?: string;
  hideHeading?: boolean;
}) {
  const [review, setReview] = useState<AttendanceRequest>();
  const [tab, setTab] = useState('pending');
  const pending = requests.filter((r) => r.status === 'pending').length;
  const sorted = [...requests]
    .filter((r) => (tab === 'pending' ? r.status === 'pending' : r.status !== 'pending'))
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  return (
    <section className="attendance-requests" aria-label="Attendance requests">
      {!self && !hideHeading && (
        <div className="attendance-requests-heading">
          <div>
            <h3>Attendance requests (ARS)</h3>
            <p>
              Review the request and choose the attendance period to approve. The approved period
              determines the corrected status and hours.
            </p>
          </div>
          <Button variant="secondary" onClick={saved}>
            Refresh requests
          </Button>
        </div>
      )}
      <SectionNavigation
        variant="secondary"
        label="ARS history"
        items={[
          { id: 'pending', label: `Pending (${pending})` },
          { id: 'past', label: 'Past requests' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {!sorted.length ? (
        <div className="hr-empty-box">
          <Clock size={36} className="hr-empty-icon" />
          <p className="hr-empty-title">
            {tab === 'pending'
              ? 'No pending attendance requests'
              : 'No past requests in the selected month'}
          </p>
          <span className="hr-empty-desc">
            {tab === 'pending'
              ? self
                ? 'Select any half-day or marked date in your attendance calendar to request a punch adjustment.'
                : 'No pending attendance regularization requests from staff for this month.'
              : 'Decided attendance requests will appear here.'}
          </span>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="attendance-requests-table">
            <thead>
              <tr>
                {!self && <th>Staff</th>}
                <th>Date / request</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={`${r.dayId}:${r.requestKey}`}>
                  {!self && (
                    <td data-label="Staff">
                      {staff.find((s) => s.id === r.staffId)?.name ?? 'Staff member'}
                    </td>
                  )}
                  <td data-label="Date / request">
                    <strong>{formatCalendarDate(r.date)}</strong>
                    <small className="attendance-request-sub">{outcome(r)}</small>
                  </td>
                  <td data-label="Reason" className="request-reason">
                    {r.reason || '—'}
                  </td>
                  <td data-label="Status">
                    <Badge
                      tone={
                        r.status === 'approved'
                          ? 'green'
                          : r.status === 'rejected'
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {titleCase(r.status)}
                    </Badge>
                  </td>
                  <td data-label="Decision">
                    {!self && canReview && r.status === 'pending' ? (
                      <Button variant="secondary" onClick={() => setReview(r)}>
                        Review request
                      </Button>
                    ) : (
                      <>
                        {r.status === 'approved' && <strong>{acceptedOutcome(r)}</strong>}
                        {r.payrollPreserved && (
                          <small className="attendance-request-sub">
                            Approved salary unchanged
                          </small>
                        )}
                        <small className="attendance-request-sub">
                          {r.reviewNote ||
                            (r.status === 'pending' ? 'Awaiting administrator' : 'No comment')}
                        </small>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {review && (
        <ReviewDialog
          key={review.requestKey}
          item={review}
          adapter={adapter}
          close={() => setReview(undefined)}
          saved={saved}
        />
      )}
    </section>
  );
}
function ReviewDialog({
  item,
  adapter,
  close,
  saved,
}: {
  item: AttendanceRequest;
  adapter: HrAdapter;
  close: () => void;
  saved: () => void;
}) {
  const [status, setStatus] = useState('approved'),
    [reviewNote, setNote] = useState(''),
    [acceptedPeriod, setAcceptedPeriod] = useState(item.scheduleMode ? 'full-day' : ''),
    [acceptedHours, setAcceptedHours] = useState(''),
    [acceptedExtraMinutes, setAcceptedExtraMinutes] = useState('0');
  return (
    <HrForm
      title="Review attendance request"
      description={`${formatCalendarDate(item.date)} · ${outcome(item)}`}
      submitLabel="Save decision"
      submitDisabled={
        status === 'approved' && (item.scheduleMode ? !acceptedHours : !acceptedPeriod)
      }
      close={close}
      submit={async () => {
        const acceptedMinutes = Number(acceptedHours) * 60 + Number(acceptedExtraMinutes);
        if (
          status === 'approved' &&
          item.scheduleMode &&
          (!Number.isInteger(acceptedMinutes) ||
            acceptedMinutes < 1 ||
            acceptedMinutes > (item.requiredMinutes || 0))
        )
          throw new Error('Enter the actual hours and minutes, up to the daily target.');
        await adapter.save(
          `/attendance-requests/${item.dayId}`,
          {
            revision: item.revision,
            requestKey: item.requestKey,
            status,
            reviewNote,
            ...(status === 'approved'
              ? item.scheduleMode
                ? {
                    acceptedPeriod,
                    acceptedMinutes,
                  }
                : { acceptedPeriod }
              : {}),
          },
          'PUT',
        );
        saved();
      }}
    >
      <div className="ars-review-summary">
        <span>Requested attendance</span>
        <strong>{outcome(item)}</strong>
        <p>{item.reason}</p>
      </div>
      {item.payrollApproved && (
        <p className="panel-note" role="note">
          Salary for this month is already approved. You can still approve or reject this request.
          Approved salary and recorded payments will stay unchanged. If a salary difference is due,
          record a separate adjustment in a later month.
        </p>
      )}
      <label className="field">
        Decision
        <select aria-label="Decision" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="approved">Approve</option>
          <option value="rejected">Reject</option>
        </select>
      </label>
      {status === 'approved' && item.scheduleMode && (
        <div className="form-grid">
          <label className="field">
            Hours to approve
            <input
              type="number"
              required
              min="0"
              step="1"
              max="23"
              value={acceptedHours}
              onChange={(e) => setAcceptedHours(e.target.value)}
            />
            <small>
              Target: {hoursText(item.requiredMinutes || 0)}. Approve only the hours actually
              attended.
            </small>
          </label>
          <label className="field">
            Additional minutes to approve
            <input
              type="number"
              required
              min="0"
              max="59"
              step="1"
              value={acceptedExtraMinutes}
              onChange={(e) => setAcceptedExtraMinutes(e.target.value)}
            />
          </label>
        </div>
      )}
      {status === 'approved' && (
        <label className="field">
          Attendance to approve
          <select
            required
            aria-label="Attendance to approve"
            value={acceptedPeriod}
            onChange={(e) => setAcceptedPeriod(e.target.value)}
          >
            <option value="">Select approved attendance</option>
            <option value="full-day">
              {item.scheduleMode ? 'Full day / short hours based on approved duration' : 'Full day'}
            </option>
            <option value="first-half">Half day · first half</option>
            <option value="second-half">Half day · second half</option>
          </select>
        </label>
      )}
      <TextField
        required={false}
        label="Decision comment (optional)"
        value={reviewNote}
        onChange={setNote}
      />
      <p className="ars-form-note">
        {status === 'approved'
          ? item.scheduleMode
            ? 'Choose the actual hours and minutes, and whether to approve a half day. Approval clears arrival penalties like regular ARS. Approved hours are paid; original punches and any remaining hours shortage stay visible.'
            : 'Choose the period the teacher actually attended, even if their request is different. Approved hours use the saved school schedule. Original punches stay in the attendance history.'
          : 'Rejecting this request keeps the existing attendance status. The teacher can submit another request if needed.'}
      </p>
    </HrForm>
  );
}
