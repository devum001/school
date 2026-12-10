import { z } from 'zod';
import { apiService, ApiError } from './apiService';
const calendarSchema = z.object({
  schoolId: z.string(),
  revision: z.number().int().nonnegative(),
  holidays: z.array(z.string()),
  holidayTitles: z.array(z.object({ date: z.string(), title: z.string() })).default([]),
});
export type SchoolCalendar = z.infer<typeof calendarSchema>;
export function liveSchoolCalendar(schoolId: string) {
  const path = `/schools/${encodeURIComponent(schoolId)}/hr/calendar`;
  const parse = (raw: unknown) => {
    const result = calendarSchema.safeParse(raw);
    if (!result.success || result.data.schoolId !== schoolId)
      throw new ApiError(0, 'INVALID_RESPONSE', 'Unable to read this school’s calendar.');
    return result.data;
  };
  return {
    load: async (signal: AbortSignal) =>
      parse(await apiService.request(path, { signal, fresh: true })),
    save: async (revision: number, holidays: string[], titles: Record<string, string>) =>
      parse(
        await apiService.request(path, {
          method: 'PUT',
          body: {
            revision,
            holidays,
            holidayTitles: holidays
              .filter((date) => titles[date]?.trim())
              .map((date) => ({ date, title: titles[date].trim() })),
          },
        }),
      ),
  };
}
