/** Only connected live areas are navigable. API authorization remains authoritative. */
export function portalAccess(
  permissions: readonly string[],
  context: { selfLinked?: boolean; teacherScoped?: boolean } = {},
) {
  const can = (key: string) => permissions.includes(key);
  const own = (key: string) => context.selfLinked !== false && can(key);
  const allowed = (path: string) => {
    if (path === '/' || path === '/overview') return can('overview.view') || own('teaching.self');
    if (path === '/contacts')
      return (
        (can('contacts.students.view') && (can('students.view') || own('teaching.self'))) ||
        (can('contacts.staff.view') && can('staff.view'))
      );
    if (path === '/classes') return can('classes.view') || own('teaching.self');
    if (path === '/academics') return can('academics.view') || own('academics.assigned.view');
    if (path === '/attendance') return can('student-attendance.view') || own('teaching.self');
    if (path === '/calendar') return true;
    if (path === '/staff/self' || path === '/staff/punch') return own('attendance.self');
    if (path.startsWith('/students')) return can('students.view');
    if (path.startsWith('/teachers') || path === '/staff' || path.startsWith('/staff/'))
      return can('staff.view');
    if (path === '/fees') return can('fees.view') || can('payroll.view');
    if (path === '/attendance/staff')
      return !context.teacherScoped && (can('attendance.manage') || can('attendance.view'));
    if (path === '/notifications')
      return (
        can('whatsapp.view') ||
        can('whatsapp.send') ||
        can('whatsapp.manage') ||
        (!context.teacherScoped && (can('overview.view') || can('school.profile.view')))
      );
    return path === '/settings';
  };
  const home =
    context.teacherScoped && own('attendance.self')
      ? '/staff/punch'
      : can('overview.view') || own('teaching.self')
        ? '/'
        : can('school.profile.view')
          ? '/settings'
          : own('attendance.self')
            ? '/staff/self'
            : can('students.view')
              ? '/students'
              : can('staff.view')
                ? '/staff'
                : can('fees.view') || can('payroll.view')
                  ? '/fees'
                  : can('attendance.manage')
                    ? '/attendance/staff'
                    : '/settings';
  return { allowed, home };
}
