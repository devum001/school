import { useState } from 'react';
import type { HrAdapter } from '../../services/hrService';
import { HrForm, TextField } from './HrForms';
import AttendanceDayDetail, { type AttendanceDay } from './AttendanceDayDetail';
import './hr-personal-calendar.css';
const reasons = [
  ['forgot-out', 'Forgot to punch out'],
  ['forgot-in', 'Forgot to punch in'],
  ['app', 'App issue'],
  ['network', 'Network issue'],
  ['other', 'Other reason'],
] as const;
export default function ArsRequestDialog({
  day,
  timezone,
  adapter,
  close,
  saved,
}: {
  day: AttendanceDay;
  timezone?: string;
  adapter: HrAdapter;
  close: () => void;
  saved: () => void;
}) {
  const [draft, setDraft] = useState({
    requestKey: crypto.randomUUID(),
    requestedPeriod: 'full-day',
    reasonCode: '',
    other: '',
    hours: String(Math.floor((day.requiredMinutes || 0) / 60)),
    minutes: String((day.requiredMinutes || 0) % 60),
  });
  return (
    <HrForm
      className="ars-request-dialog"
      title="Attendance correction (ARS)"
      description="Choose the attendance you are requesting for this day."
      submitLabel="Submit ARS"
      submitDisabled={!draft.reasonCode || (draft.reasonCode === 'other' && !draft.other.trim())}
      close={close}
      submit={async () => {
        if (!draft.reasonCode || (draft.reasonCode === 'other' && !draft.other.trim())) {
          throw new Error('Select a reason and explain it if you choose Other.');
        }
        const reason =
          draft.reasonCode === 'other'
            ? draft.other.trim()
            : reasons.find(([code]) => code === draft.reasonCode)?.[1];
        const requestedMinutes = Number(draft.hours) * 60 + Number(draft.minutes);
        if (
          day.scheduleMode &&
          (!Number.isInteger(requestedMinutes) ||
            requestedMinutes < 1 ||
            requestedMinutes > (day.requiredMinutes || 0))
        )
          throw new Error('Enter the actual hours and minutes, up to the daily target.');
        await adapter.save('/attendance-requests', {
          requestKey: draft.requestKey,
          date: day.date,
          ...(day.scheduleMode ? { requestedMinutes } : {}),
          requestedPeriod: draft.requestedPeriod,
          reasonCode: draft.reasonCode,
          reason: reason || '',
        });
        saved();
      }}
    >
      <AttendanceDayDetail
        date={day.date}
        day={day}
        status={day.status ?? 'invalid'}
        timezone={timezone}
      />
      {day.scheduleMode && (
        <div className="form-grid">
          <label className="field">
            Hours actually attended
            <input
              type="number"
              required
              min="0"
              max="23"
              step="1"
              value={draft.hours}
              onChange={(e) => setDraft({ ...draft, hours: e.target.value })}
            />
            <small>
              Daily target: {(day.requiredMinutes || 0) / 60} hours. Your administrator can approve
              different hours.
            </small>
          </label>
          <label className="field">
            Additional minutes
            <input
              type="number"
              required
              min="0"
              max="59"
              step="1"
              value={draft.minutes}
              onChange={(e) => setDraft({ ...draft, minutes: e.target.value })}
            />
          </label>
        </div>
      )}
      <label className="field">
        ARS type
        <select
          aria-label="ARS type"
          value={draft.requestedPeriod}
          onChange={(e) => setDraft({ ...draft, requestedPeriod: e.target.value })}
        >
          <option value="full-day">Full day</option>
          <option value="first-half">First half</option>
          <option value="second-half">Second half</option>
        </select>
      </label>
      <label className="field">
        Reason
        <select
          required
          aria-label="ARS reason"
          value={draft.reasonCode}
          onChange={(e) => setDraft({ ...draft, reasonCode: e.target.value })}
        >
          <option value="">Select a reason</option>
          {reasons.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {draft.reasonCode === 'other' && (
        <TextField
          label="Explain the reason"
          value={draft.other}
          onChange={(other) => setDraft({ ...draft, other })}
        />
      )}
      <p className="ars-form-note">
        {day.status === 'half-day'
          ? 'Your attendance stays Half day while this request is reviewed. Your administrator chooses the final attendance when approving.'
          : 'Your administrator will review this request. The existing attendance status stays until approval.'}
      </p>
    </HrForm>
  );
}
