import { PageHeading, Panel } from '../../components/ui/Primitives';
import { useLiveSchool } from '../live/schoolContext';
import SharedSchoolCalendar from './SharedSchoolCalendar';
export default function LiveCalendarWorkspace() {
  const { access, profile } = useLiveSchool();
  const canManage =
    access.owner ||
    access.permissions.some((permission) =>
      ['school.profile.manage', 'attendance.manage', 'payroll.manage'].includes(permission),
    );
  return (
    <div className="school-calendar-workspace">
      <PageHeading title="School Calendar & Holidays" />
      <Panel>
        <SharedSchoolCalendar canManage={canManage} workingDays={profile?.school.hours?.days} />
      </Panel>
    </div>
  );
}
