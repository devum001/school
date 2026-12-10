import { Button } from '../../components/ui/Primitives';
import { useLiveSchool } from '../live/schoolContext';
import SchoolCalendarSettings from '../settings/SchoolCalendarSettings';
export default function SharedSchoolCalendar({
  workingDays,
  canManage,
}: {
  workingDays?: string[];
  canManage: boolean;
}) {
  const { schoolId, calendar } = useLiveSchool();
  if (!calendar?.data)
    return calendar?.error ? (
      <div role="alert">
        <p>{calendar.error}</p>
        <Button onClick={calendar.reload}>Retry school calendar</Button>
      </div>
    ) : (
      <p role="status">Loading school calendar…</p>
    );
  return (
    <>
      {calendar.error && <p role="alert">Unable to refresh holidays. {calendar.error}</p>}
      <SchoolCalendarSettings
        key={schoolId}
        initialHolidays={calendar.data.holidays}
        initialTitles={calendar.titles}
        workingDays={workingDays}
        onSave={calendar.save}
        canManage={canManage}
        shared
      />
    </>
  );
}
