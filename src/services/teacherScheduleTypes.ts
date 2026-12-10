import { z } from 'zod';
export const teacherScheduleSchema = z.object({
  effectiveFrom: z.string(),
  mode: z.enum(['regular', 'fixed', 'flexible']),
  days: z.array(
    z.object({
      weekday: z.number(),
      requiredMinutes: z.number(),
      start: z.string(),
      end: z.string(),
      lateAfter: z.string().default(''),
      halfDayAfter: z.string().default(''),
    }),
  ),
});
export type TeacherSchedule = z.infer<typeof teacherScheduleSchema>;
export const attendanceWorkRulesSchema = z.object({
  scheduleMode: z.enum(['fixed', 'flexible']).optional(),
  requiredMinutes: z.number().optional(),
  timezone: z.string(),
  start: z.string(),
  end: z.string(),
  lateAfter: z.string(),
  halfDayAfter: z.string().optional(),
});
export function customScheduleOn(
  history: TeacherSchedule[] | undefined,
  date: string,
  saved?: z.infer<typeof attendanceWorkRulesSchema>,
) {
  if (saved) return saved.scheduleMode ? saved : undefined;
  const version = [...(history || [])]
    .filter((v) => v.effectiveFrom <= date)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1);
  if (!version || version.mode === 'regular') return undefined;
  const day = version.days.find((d) => d.weekday === new Date(`${date}T12:00:00Z`).getUTCDay());
  return {
    scheduleMode: version.mode,
    requiredMinutes: day?.requiredMinutes || 0,
    start: day?.start || '',
    end: day?.end || '',
    lateAfter: day?.lateAfter || '',
    halfDayAfter: day?.halfDayAfter || '',
  };
}
export function scheduleDraft(
  history: TeacherSchedule[] | undefined,
  today: string,
  existing: boolean,
): TeacherSchedule {
  const next = new Date(`${today}T12:00:00Z`);
  if (existing) next.setUTCDate(next.getUTCDate() + 1);
  const minimum = next.toISOString().slice(0, 10);
  const latest = [...(history || [])]
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1);
  return {
    mode: latest?.mode || 'regular',
    days: latest?.days.map((d) => ({ ...d })) || [],
    effectiveFrom: latest && latest.effectiveFrom > minimum ? latest.effectiveFrom : minimum,
  };
}
export const hoursText = (minutes: number) =>
  `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;
