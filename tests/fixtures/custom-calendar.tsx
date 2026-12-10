import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import AttendanceCalendar from '../../src/features/hr/AttendanceCalendar';
import type { HrStaff, HrWorkspace } from '../../src/services/hrService';
import '../../src/styles/global.css';
import '../../src/features/hr/hr.css';
const mode = new URLSearchParams(location.search).get('mode') === 'flexible' ? 'flexible' : 'fixed';
const staff: HrStaff = {
  id: 'teacher',
  schoolId: 'school',
  revision: 0,
  name: 'Custom Teacher',
  code: 'T1',
  department: '',
  designation: 'Teacher',
  teaching: true,
  status: 'active',
  joinedOn: '2026-01-01',
  attendanceSchedules: [
    {
      effectiveFrom: '2026-01-01',
      mode,
      days: [
        {
          weekday: 3,
          requiredMinutes: 240,
          start: '12:00',
          end: '16:00',
          lateAfter: '12:15',
          halfDayAfter: '14:00',
        },
      ],
    },
  ],
};
const data: HrWorkspace = {
  today: '2026-12-10',
  timezone: 'UTC',
  schoolTime: '18:00',
  staff: [staff],
  employment: [],
  attendance: [],
  leaves: [],
  payroll: [],
  payments: [],
  advances: [],
  settings: {
    id: 'settings',
    schoolId: 'school',
    revision: 0,
    departments: [],
    start: '08:00',
    end: '15:00',
    lateAfter: '08:15',
    halfDayMinutes: 240,
    workingDays: [1, 2, 3, 4, 5],
    holidays: [],
    paymentDay: 1,
    deductionBasis: 'basic',
    divisor: 'working',
    paidLeaveDays: 12,
    maxAccuracy: 100,
    locations: [],
  },
};

data.attendance = [
  { date: '2026-12-07', status: 'late' as const, workingMinutes: 240, shortMinutes: 0, late: true },
  {
    date: '2026-12-08',
    status: 'half-day' as const,
    workingMinutes: 220,
    shortMinutes: 20,
    late: true,
  },
  {
    date: '2026-12-09',
    status: 'short-hours' as const,
    workingMinutes: 220,
    shortMinutes: 20,
    late: false,
  },
].map((day) => ({
  ...day,
  id: day.date,
  schoolId: 'school',
  staffId: 'teacher',
  revision: 1,
  scheduleMode: mode,
  requiredMinutes: 240,
  reason: '',
  decision: 'pending',
  unpaidUnits: 0,
  inProgress: false,
}));
if (new URLSearchParams(location.search).has('hours')) {
  data.attendance.forEach((day) => {
    day.expectedWorkMinutes = 240;
    day.hoursDayClosed = true;
  });
  const sample = data.attendance[0];
  data.attendance.push(
    { ...sample, id: 'absence', date: '2026-12-04', status: 'absent', workingMinutes: null },
    {
      ...sample,
      id: 'missing',
      date: '2026-12-03',
      status: 'invalid',
      workingMinutes: null,
      missedPunchOut: true,
    },
    {
      ...sample,
      id: 'today',
      date: '2026-12-10',
      status: 'present',
      inProgress: true,
      hoursDayClosed: false,
      workingMinutes: 60,
    },
    {
      ...sample,
      id: 'future',
      date: '2026-12-11',
      status: 'pending',
      hoursDayClosed: false,
      workingMinutes: null,
    },
  );
}
if (new URLSearchParams(location.search).has('regular')) {
  data.attendance.forEach((day) => {
    day.expectedWorkMinutes = undefined;
    day.scheduleMode = undefined;
  });
}
const router = createMemoryRouter([
  {
    path: '/',
    element: (
      <main style={{ maxWidth: 1000, margin: '32px auto' }}>
        <div id="hr-self-ars-portal-slot" />
        <AttendanceCalendar
          data={data}
          month="2026-12"
          ars={{
            adapter: {
              load: async () => data,
              save: async () => {},
            },
            saved: () => {},
          }}
        />
      </main>
    ),
  },
]);
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
