import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FeedbackProvider } from '../../src/app/Feedback';
import SchoolCalendarSettings from '../../src/features/settings/SchoolCalendarSettings';
function CalendarFixture() {
  const [calendar, setCalendar] = useState({
    holidays: [] as string[],
    titles: {} as Record<string, string>,
  });
  async function load() {
    setCalendar(await (await fetch('/calendar-fixture')).json());
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <FeedbackProvider>
      <button onClick={load}>Reload shared calendar</button>
      <SchoolCalendarSettings
        shared
        initialHolidays={calendar.holidays}
        initialTitles={calendar.titles}
        onSave={async (holidays, titles) => {
          const response = await fetch('/calendar-fixture', {
            method: 'PUT',
            body: JSON.stringify({ holidays, titles }),
          });
          if (!response.ok) throw new Error('Holiday save failed');
          setCalendar(await response.json());
        }}
      />
    </FeedbackProvider>
  );
}
createRoot(document.getElementById('root')!).render(<CalendarFixture />);
