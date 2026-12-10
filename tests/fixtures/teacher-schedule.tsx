import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { StaffEditor } from '../../src/features/teachers/LiveStaff';
import type { Person } from '../../src/services/onboardingService';
import '../../src/styles/global.css';
const editing = new URLSearchParams(location.search).has('edit');
const person: Person = {
  id: '111111111111111111111111',
  schoolId: '222222222222222222222222',
  code: 'T01',
  name: 'Test Teacher',
  status: 'active',
  revision: 4,
  teaching: true,
  joinedOn: '2026-01-01',
  attendanceSchedules: [
    {
      effectiveFrom: '2026-01-01',
      mode: 'flexible',
      days: [
        {
          weekday: 1,
          requiredMinutes: 120,
          start: '00:00',
          end: '23:59',
          lateAfter: '',
          halfDayAfter: '',
        },
      ],
    },
  ],
};
const router = createMemoryRouter([
  {
    path: '/',
    element: (
      <StaffEditor
        schoolId="222222222222222222222222"
        person={editing ? person : undefined}
        teaching
        close={() => {}}
        saved={(p) => {
          document.body.dataset.saved = p.id;
        }}
      />
    ),
  },
]);
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
