import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import ArsRequestDialog from '../../src/features/hr/ArsRequestDialog';
import AttendanceRequests from '../../src/features/hr/AttendanceRequests';
import type { AttendanceRequest } from '../../src/services/attendanceTypes';
import type { HrAdapter } from '../../src/services/hrService';
import '../../src/styles/global.css';
import '../../src/features/hr/hr.css';

const request: AttendanceRequest = {
  dayId: 'day',
  schoolId: 'school',
  staffId: 'teacher',
  date: '2026-11-04',
  revision: 1,
  requestKey: 'request-key-123456',
  requestedStatus: 'present',
  ...(new URLSearchParams(location.search).has('custom')
    ? { scheduleMode: 'flexible' as const, requiredMinutes: 240, requestedMinutes: 240 }
    : {}),
  requestedPeriod: 'full-day',
  reasonCode: 'forgot-out',
  reason: 'Forgot to punch out',
  requestedAt: '2026-11-05T08:00:00Z',
  status: 'pending',
  reviewNote: '',
  late: false,
  payrollApproved: new URLSearchParams(location.search).has('payrollApproved'),
};

function Fixture() {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState(request);
  const adapter: HrAdapter = {
    load: async () => {
      throw new Error('Not used by this fixture');
    },
    save: async (path, body, method = 'POST') => {
      const response = await fetch('/ars-fixture', {
        method,
        body: JSON.stringify({ path, body }),
      });
      if (!response.ok) throw new Error('Unable to save decision');
      const data = body as Partial<AttendanceRequest>;
      if (method === 'PUT')
        setItem({
          ...item,
          ...data,
          payrollPreserved: !!item.payrollApproved && data.status === 'approved',
        });
    },
  };
  return (
    <>
      <button onClick={() => setOpen(true)}>Request correction</button>
      {open && (
        <ArsRequestDialog
          day={{
            date: request.date,
            status: 'invalid',
            scheduleMode: request.scheduleMode,
            requiredMinutes: request.requiredMinutes,
          }}
          timezone="UTC"
          adapter={adapter}
          close={() => setOpen(false)}
          saved={() => {}}
        />
      )}
      <AttendanceRequests requests={[item]} self={false} adapter={adapter} saved={() => {}} />
    </>
  );
}
const router = createMemoryRouter([{ path: '/', element: <Fixture /> }]);
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
