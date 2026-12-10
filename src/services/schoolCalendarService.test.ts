import { afterEach, expect, it, vi } from 'vitest';
import { apiService } from './apiService';
import { liveSchoolCalendar } from './schoolCalendarService';
afterEach(() => vi.restoreAllMocks());
const calendar = {
  schoolId: 'school',
  revision: 2,
  holidays: ['2026-12-25'],
  holidayTitles: [{ date: '2026-12-25', title: 'Winter break' }],
};
it('loads fresh school-scoped dates and titles, and refuses foreign data', async () => {
  const request = vi.spyOn(apiService, 'request').mockResolvedValue(calendar);
  const source = liveSchoolCalendar('school');
  const signal = new AbortController().signal;
  expect(await source.load(signal)).toEqual(calendar);
  expect(request).toHaveBeenCalledWith('/schools/school/hr/calendar', { signal, fresh: true });
  request.mockResolvedValue({ ...calendar, schoolId: 'other' });
  await expect(source.load(signal)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});
it('uses returned revisions for consecutive edits and propagates save failures', async () => {
  const request = vi.spyOn(apiService, 'request').mockResolvedValue({ ...calendar, revision: 3 });
  const source = liveSchoolCalendar('school');
  const saved = await source.save(2, calendar.holidays, {
    '2026-12-25': ' Winter break ',
    '2026-12-26': 'Unselected',
  });
  expect(request).toHaveBeenLastCalledWith('/schools/school/hr/calendar', {
    method: 'PUT',
    body: { revision: 2, holidays: calendar.holidays, holidayTitles: calendar.holidayTitles },
  });
  await source.save(saved.revision, [], {});
  expect(request).toHaveBeenLastCalledWith('/schools/school/hr/calendar', {
    method: 'PUT',
    body: { revision: 3, holidays: [], holidayTitles: [] },
  });
  request.mockRejectedValue(new Error('Save failed'));
  await expect(source.save(3, [], {})).rejects.toThrow('Save failed');
});
