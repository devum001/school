import { useState } from 'react';
import { Button } from '../../components/ui/Primitives';
import type { TeacherSchedule } from '../../services/teacherScheduleTypes';
import { hoursText } from '../../services/teacherScheduleTypes';
import './teacher-schedule.css';
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
type ScheduleDay = TeacherSchedule['days'][number];
const defaultDay = (weekday: number): ScheduleDay => ({
  weekday,
  requiredMinutes: 120,
  start: '12:00',
  end: '14:00',
  lateAfter: '12:00',
  halfDayAfter: '',
});
const sameTimings = (a: ScheduleDay, b: ScheduleDay) =>
  a.requiredMinutes === b.requiredMinutes &&
  a.start === b.start &&
  a.end === b.end &&
  a.lateAfter === b.lateAfter &&
  a.halfDayAfter === b.halfDayAfter;
export default function TeacherScheduleFields({
  value,
  onChange,
  minimum,
  existing,
}: {
  value: TeacherSchedule;
  onChange: (value: TeacherSchedule) => void;
  minimum: string;
  existing: boolean;
}) {
  const [perDay, setPerDay] = useState(() =>
    value.days.some((d) => !sameTimings(d, value.days[0])),
  );
  const days = value.days.slice().sort((a, b) => (a.weekday || 7) - (b.weekday || 7));
  const changeMode = (mode: TeacherSchedule['mode']) =>
    onChange({
      ...value,
      mode,
      days:
        mode === 'regular'
          ? []
          : (value.days.length ? value.days : [1, 2, 3, 4, 5, 6].map(defaultDay)).map((d) => ({
              ...d,
              ...(mode === 'flexible'
                ? { start: '00:00', end: '23:59', lateAfter: '', halfDayAfter: '' }
                : d.start === '00:00'
                  ? { ...defaultDay(d.weekday), requiredMinutes: d.requiredMinutes }
                  : {}),
            })),
    });
  const applyCommonSchedule = () => {
    if (days[0])
      onChange({ ...value, days: value.days.map((d) => ({ ...days[0], weekday: d.weekday })) });
    setPerDay(false);
  };
  return (
    <section className="teacher-schedule-fields" aria-label="Teacher attendance schedule">
      <h3>Attendance schedule</h3>
      <label className="field">
        Teacher attendance type
        <select
          value={value.mode === 'regular' ? 'regular' : 'custom'}
          onChange={(e) => changeMode(e.target.value === 'regular' ? 'regular' : 'fixed')}
        >
          <option value="regular">Regular — school hours</option>
          <option value="custom">Custom — own timings or hours</option>
        </select>
      </label>
      {value.mode === 'regular' ? (
        <p className="panel-note">
          Uses the school’s existing working days, late and half-day rules.
        </p>
      ) : (
        <>
          <label className="field">
            How does this teacher work?
            <select
              value={value.mode}
              onChange={(e) => changeMode(e.target.value as TeacherSchedule['mode'])}
            >
              <option value="fixed">Fixed timings — for example, 12 PM to 4 PM</option>
              <option value="flexible">
                Flexible hours — daily hours with optional arrival cutoffs
              </option>
            </select>
          </label>
          <p className="panel-note">
            Choose working days. Set the schedule once for all selected days, or customize
            individual days. School holidays still apply.
          </p>
          <div className="teacher-schedule-days">
            {[1, 2, 3, 4, 5, 6, 0].map((weekday) => (
              <label key={weekday}>
                <input
                  type="checkbox"
                  checked={value.days.some((d) => d.weekday === weekday)}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      days: e.target.checked
                        ? [
                            ...value.days,
                            {
                              ...(days[0] ||
                                (value.mode === 'flexible'
                                  ? {
                                      ...defaultDay(weekday),
                                      start: '00:00',
                                      end: '23:59',
                                      lateAfter: '',
                                      halfDayAfter: '',
                                    }
                                  : defaultDay(weekday))),
                              weekday,
                            },
                          ]
                        : value.days.filter((d) => d.weekday !== weekday),
                    })
                  }
                />
                {weekdays[weekday]}
              </label>
            ))}
          </div>
          <label className="field">
            Daily schedule setup
            <select
              value={perDay ? 'individual' : 'same'}
              onChange={(e) =>
                e.target.value === 'same' ? applyCommonSchedule() : setPerDay(true)
              }
            >
              <option value="same">Same schedule for all working days</option>
              <option value="individual">Customize each working day</option>
            </select>
          </label>
          {!days.length && <p className="form-error">Select at least one working day.</p>}
          {(perDay ? days : days.slice(0, 1)).map((day) => (
            <fieldset className="teacher-schedule-day" key={day.weekday}>
              <legend>{perDay ? weekdays[day.weekday] : 'All selected working days'}</legend>
              <DayFields
                day={day}
                fixed={value.mode === 'fixed'}
                update={(changes) =>
                  onChange({
                    ...value,
                    days: value.days.map((d) =>
                      !perDay || d.weekday === day.weekday ? { ...d, ...changes } : d,
                    ),
                  })
                }
              />
              {perDay && days.length > 1 && day === days[0] && (
                <Button type="button" variant="secondary" onClick={applyCommonSchedule}>
                  Use these timings and hours for all working days
                </Button>
              )}
            </fieldset>
          ))}
          <p className="panel-note">
            Late arrivals show yellow; the optional half-day cutoff shows purple. Short hours have
            their own colour and show the missing minutes. Breaks between sessions are excluded. ARS
            and admin corrections use this date’s saved rules.
          </p>
        </>
      )}
      {(existing || value.mode !== 'regular') && (
        <label className="field">
          Effective from
          <input
            type="date"
            required
            min={minimum}
            value={value.effectiveFrom}
            onChange={(e) => onChange({ ...value, effectiveFrom: e.target.value })}
          />
          <small>
            {existing
              ? 'Changes start tomorrow or later. Previous attendance keeps its saved rules.'
              : 'This schedule applies from this date.'}
          </small>
        </label>
      )}
    </section>
  );
}
function DayFields({
  day,
  fixed,
  update,
}: {
  day: ScheduleDay;
  fixed: boolean;
  update: (changes: Partial<ScheduleDay>) => void;
}) {
  return (
    <div className="form-grid">
      {fixed && (
        <>
          <label className="field">
            Start time
            <input
              type="time"
              required
              value={day.start}
              onChange={(e) => update({ start: e.target.value, lateAfter: e.target.value })}
            />
          </label>
          <label className="field">
            End time
            <input
              type="time"
              required
              value={day.end}
              onChange={(e) => update({ end: e.target.value })}
            />
          </label>
        </>
      )}
      <label className="field">
        Required hours
        <input
          type="number"
          required
          min="0.25"
          max="23.75"
          step="0.25"
          value={day.requiredMinutes / 60}
          onChange={(e) => update({ requiredMinutes: Math.round(Number(e.target.value) * 60) })}
        />
        <small>{hoursText(day.requiredMinutes)} to complete</small>
      </label>
      <label className="field">
        {fixed ? 'Late after' : 'Late after (optional)'}
        <input
          type="time"
          required={fixed}
          value={day.lateAfter}
          onChange={(e) => update({ lateAfter: e.target.value })}
        />
        {!fixed && <small>Leave empty if arrival time should not mark this teacher late.</small>}
      </label>
      <label className="field">
        Half-day arrival cutoff (optional)
        <input
          type="time"
          value={day.halfDayAfter}
          onChange={(e) => update({ halfDayAfter: e.target.value })}
        />
      </label>
    </div>
  );
}
