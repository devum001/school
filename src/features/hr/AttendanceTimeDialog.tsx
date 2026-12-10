import { useCallback, useState } from 'react';
import type { HrAdapter, HrStaff, HrWorkspace } from '../../services/hrService';
import { LoadingOverlay } from '../../components/ui/Primitives';
import { HrForm, TextField } from './HrForms';
import AttendanceDayDetail from './AttendanceDayDetail';
import { useRemote } from '../live/useRemote';
import './manual-attendance.css';
import { customScheduleOn, hoursText } from '../../services/teacherScheduleTypes';
const options = [
  ['in', 'Punch-in only'],
  ['out', 'Punch-out only'],
  ['both', 'Both times'],
  ['absent', 'Mark absent'],
] as const;
export default function AttendanceTimeDialog({
  adapter,
  data,
  staff,
  date,
  close,
  saved,
  canMarkLeave = false,
  canRepairInitialSchedule = false,
}: {
  adapter: HrAdapter;
  data: HrWorkspace;
  staff: HrStaff;
  date: string;
  close: () => void;
  saved: (date?: string) => void;
  canMarkLeave?: boolean;
  canRepairInitialSchedule?: boolean;
}) {
  const [selectedDate, setDate] = useState(date);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(selectedDate);
  const month = validDate ? selectedDate.slice(0, 7) : date.slice(0, 7);
  const load = useCallback(
    (signal: AbortSignal) =>
      month === date.slice(0, 7) ? Promise.resolve(data) : adapter.load(month, false, signal),
    [adapter, data, date, month],
  );
  const state = useRemote(load);
  const day = state.data?.attendance.find((d) => d.staffId === staff.id && d.date === selectedDate);
  const initialSchedule = staff.attendanceSchedules?.[0];
  const initialScheduleGap =
    staff.attendanceSchedules?.length === 1 &&
    initialSchedule &&
    initialSchedule.mode !== 'regular' &&
    staff.joinedOn < initialSchedule.effectiveFrom &&
    selectedDate >= staff.joinedOn &&
    selectedDate < initialSchedule.effectiveFrom;
  const [repairInitial, setRepairInitial] = useState(false);
  const applyInitialSchedule = !!(canRepairInitialSchedule && initialScheduleGap && repairInitial);
  const schedule = applyInitialSchedule
    ? customScheduleOn([{ ...initialSchedule!, effectiveFrom: staff.joinedOn }], selectedDate)
    : customScheduleOn(staff.attendanceSchedules, selectedDate, day?.workRules);
  const timezone = day?.workRules?.timezone || data.timezone;
  const start = schedule
    ? schedule.scheduleMode === 'fixed'
      ? schedule.start
      : ''
    : data.settings.start;
  const end = schedule
    ? schedule.scheduleMode === 'fixed'
      ? schedule.end
      : ''
    : data.settings.end;
  const [entry, setEntry] = useState<{
    date: string;
    kind?: string;
    punchIn?: string;
    punchOut?: string;
  }>({ date });
  const [reason, setReason] = useState('');
  const [leaveKind, setLeaveKind] = useState('casual');
  const approvedLeave = state.data?.leaves.find(
    (l) =>
      l.staffId === staff.id &&
      l.status === 'approved' &&
      (l.approvedDates?.includes(selectedDate) ||
        (!l.approvedDates?.length && l.start <= selectedDate && l.end >= selectedDate)),
  );
  const leaveAction = approvedLeave?.source === 'admin-attendance' ? 'cancel' : 'mark';
  const balance = state.data?.leaveUsage?.find((l) => l.staffId === staff.id)?.balanceDays;
  const local = (value: string | undefined, fallback: string) =>
    value
      ? new Intl.DateTimeFormat('en-GB', {
          timeZone: timezone,
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(new Date(value))
      : fallback;
  const current = entry.date === selectedDate ? entry : { date: selectedDate };
  const kind = current.kind ?? (day?.punchIn ? (day.punchOut ? 'both' : 'out') : 'in');
  const punchIn =
    current.punchIn ??
    local(day?.punchIn, selectedDate === data.today ? (data.schoolTime ?? start) : start);
  const punchOut =
    current.punchOut ??
    local(day?.punchOut, selectedDate === data.today ? (data.schoolTime ?? end) : end);
  const update = (patch: Partial<typeof entry>) =>
    setEntry({ ...current, ...patch, date: selectedDate });
  return (
    <HrForm
      title={`Mark / correct attendance · ${staff.name}`}
      description={`Record attendance on behalf of this staff member. Times use the attendance timezone (${timezone}).`}
      close={close}
      submitLabel={
        kind === 'leave'
          ? leaveAction === 'cancel'
            ? 'Remove marked leave'
            : 'Mark leave · use 1 day'
          : kind === 'both'
            ? 'Save both times'
            : kind === 'absent'
              ? 'Mark absent'
              : kind === 'in'
                ? 'Save punch-in'
                : 'Save punch-out'
      }
      submit={async () => {
        if (!state.data || state.loading) throw new Error('Please wait for attendance to load.');
        if (
          !validDate ||
          (kind !== 'leave' && selectedDate > data.today) ||
          selectedDate < staff.joinedOn
        )
          throw new Error('Choose a date from the joining date through today.');
        if (kind === 'leave') {
          if (!canMarkLeave) throw new Error('Leave approval permission is required.');
          await adapter.save(
            `/staff/${staff.id}/attendance-leave`,
            {
              date: selectedDate,
              revision: day?.revision ?? 0,
              action: leaveAction,
              kind: leaveKind,
              reason: reason.trim(),
            },
            'PUT',
          );
          saved(selectedDate);
          return;
        }
        await adapter.save(
          `/staff/${staff.id}/${kind === 'absent' ? 'attendance' : 'attendance-times'}`,
          {
            date: selectedDate,
            revision: day?.revision ?? 0,
            reason: reason.trim(),
            ...(kind === 'absent'
              ? { status: 'absent', decision: 'paid', unpaidUnits: 0 }
              : {
                  ...(applyInitialSchedule
                    ? {
                        applyInitialScheduleFromJoining: true,
                        staffRevision: staff.revision,
                      }
                    : {}),
                  ...(['in', 'both'].includes(kind) ? { punchIn } : {}),
                  ...(['out', 'both'].includes(kind) ? { punchOut } : {}),
                }),
          },
          'PUT',
        );
        saved(selectedDate);
      }}
    >
      <TextField label="Attendance date" type="date" value={selectedDate} onChange={setDate} />
      {initialScheduleGap && (
        <div className="manual-attendance-hint" role="note">
          <p>
            This teacher joined on {staff.joinedOn}, but their initial custom schedule starts on{' '}
            {initialSchedule!.effectiveFrom}. This earlier date currently uses school timings.
          </p>
          {canRepairInitialSchedule && !['absent', 'leave'].includes(kind) && (
            <label>
              <input
                type="checkbox"
                checked={repairInitial}
                onChange={(e) => setRepairInitial(e.target.checked)}
              />{' '}
              Apply the initial schedule from joining date when saving
              <p>
                Recalculates earlier admin-entered attendance with the same initial timings and
                required hours. Existing device punches, ARS, leave decisions and approved payroll
                are protected.
              </p>
            </label>
          )}
        </div>
      )}
      <LoadingOverlay local loading={state.loading} label="Loading attendance…">
        <AttendanceDayDetail
          date={validDate ? selectedDate : date}
          day={day}
          status={day?.status ?? 'unmarked'}
          timezone={timezone}
        />
        {schedule && (
          <p className="manual-attendance-hint">
            {schedule.scheduleMode === 'fixed'
              ? `Fixed timings: ${schedule.start}–${schedule.end}.`
              : 'Flexible hours.'}{' '}
            {schedule.requiredMinutes
              ? `${hoursText(schedule.requiredMinutes)} required for this date.`
              : 'No working hours scheduled for this date.'}
            {schedule.lateAfter && schedule.lateAfter !== '23:59'
              ? ` Late after ${schedule.lateAfter}.`
              : ''}
            {schedule.halfDayAfter ? ` Half day after ${schedule.halfDayAfter}.` : ''}
          </p>
        )}
        <fieldset className="manual-attendance-options">
          <legend>What would you like to record?</legend>
          {[
            ...options,
            ...(canMarkLeave && (!approvedLeave || leaveAction === 'cancel')
              ? [['leave', leaveAction === 'cancel' ? 'Remove marked leave' : 'Mark leave']]
              : []),
          ].map(([value, label]) => (
            <label key={value} className={kind === value ? 'selected' : ''}>
              <input
                type="radio"
                name="manual-attendance-kind"
                value={value}
                checked={kind === value}
                onChange={() => update({ kind: value })}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {kind === 'leave' && (
          <>
            {leaveAction === 'mark' && (
              <label className="field">
                Leave type
                <select value={leaveKind} onChange={(e) => setLeaveKind(e.target.value)}>
                  <option value="casual">Casual</option>
                  <option value="sick">Sick</option>
                  <option value="other">Other</option>
                </select>
              </label>
            )}
            <p className="panel-note" role="note">
              {leaveAction === 'mark'
                ? `Records one full day of paid leave and uses 1 day from the leave balance.${balance != null ? ` Current balance: ${balance} days.` : ''} Any automatic absence charge for this date is replaced, not charged twice. Future working days can also be marked.`
                : 'Removes this admin-recorded leave. The balance is recalculated from the original attendance; an absence deduction may apply again.'}
            </p>
          </>
        )}
        <div className="form-grid">
          {['in', 'both'].includes(kind) && (
            <TextField
              label="Punch-in time"
              type="time"
              value={punchIn}
              onChange={(value) => update({ punchIn: value })}
            />
          )}
          {['out', 'both'].includes(kind) && (
            <TextField
              label="Punch-out time"
              type="time"
              value={punchOut}
              onChange={(value) => update({ punchOut: value })}
            />
          )}
        </div>
        <p className="manual-attendance-hint">
          {kind === 'in'
            ? 'An open punch-in today shows the teacher as on duty. They can punch out from their own account.'
            : kind === 'out'
              ? 'This records departure and keeps any existing arrival time. If arrival is missing, the day stays Invalid until corrected.'
              : kind === 'both'
                ? schedule
                  ? schedule.scheduleMode === 'fixed'
                    ? 'Arrival and departure use this teacher’s saved timings, arrival cutoffs and required hours.'
                    : 'Attendance uses completed hours and any saved arrival cutoffs. A shortage stays visible, including on a half day.'
                  : 'Arrival and departure are saved together; the school’s late and half-day rules apply.'
                : kind === 'leave'
                  ? 'Existing punches, pending ARS, and approved payroll must be resolved before changing leave.'
                  : 'This marks an absence. Salary changes remain a separate decision.'}
        </p>
        {schedule && (day?.sessions?.length || 0) > 1 && !['absent', 'leave'].includes(kind) && (
          <p className="manual-attendance-hint">
            Correct the first arrival or final departure. Breaks between recorded sessions remain
            excluded.
          </p>
        )}
      </LoadingOverlay>
      <TextField label="Comment (optional)" required={false} value={reason} onChange={setReason} />
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <p className="ars-form-note">
        Changes are attributed to your administrator account. Original device punches remain in the
        audit history.
      </p>
    </HrForm>
  );
}
