import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import AttendanceTimeDialog from '../../src/features/hr/AttendanceTimeDialog';
import type { HrAdapter, HrStaff, HrWorkspace } from '../../src/services/hrService';
import '../../src/styles/global.css';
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
export const data: HrWorkspace = {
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
if (new URLSearchParams(location.search).has('markedLeave')) {
  data.leaves = [
    {
      id: 'leave',
      schoolId: 'school',
      staffId: 'teacher',
      revision: 1,
      start: '2026-12-09',
      end: '2026-12-09',
      kind: 'sick',
      units: 1,
      status: 'approved',
      paid: true,
      reason: 'Sick',
      source: 'admin-attendance',
      approvedDates: ['2026-12-09'],
      chargedDays: 1,
      reviewNote: '',
    },
  ];
}
if (new URLSearchParams(location.search).has('initialGap')) {
  staff.joinedOn = '2026-12-01';
  staff.attendanceSchedules![0].effectiveFrom = '2026-12-10';
  staff.attendanceSchedules![0].days = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    requiredMinutes: 180,
    start: '00:00',
    end: '23:59',
    lateAfter: '',
    halfDayAfter: '',
  }));
}
const adapter: HrAdapter = {
  load: async () => data,
  save: async (path, body, method) => {
    const response = await fetch('/manual-attendance-fixture', {
      method,
      body: JSON.stringify({ path, body }),
    });
    if (!response.ok) throw new Error('Could not save attendance');
  },
};
const router = createMemoryRouter([
  {
    path: '/',
    element: (
      <AttendanceTimeDialog
        canRepairInitialSchedule={new URLSearchParams(location.search).has('initialGap')}
        canMarkLeave={new URLSearchParams(location.search).has('leaveAllowed')}
        staff={staff}
        data={data}
        date="2026-12-09"
        adapter={adapter}
        close={() => {}}
        saved={() => {
          document.body.dataset.saved = 'true';
        }}
      />
    ),
  },
]);
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
