export const SCHOOL_TIME_ZONE = 'Asia/Kolkata';

/** Calendar dates follow the school timezone, regardless of the viewer's device timezone. */
export function getSchoolDate(now: Date = new Date(), timezone = SCHOOL_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function shiftCalendarDate(date: string, days: number): string {
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function getCalendarWeekMonday(date: string): string {
  const cur = new Date(`${date}T12:00:00Z`);
  const day = cur.getUTCDay();
  const diff = (day === 0 ? -6 : 1) - day;
  cur.setUTCDate(cur.getUTCDate() + diff);
  return cur.toISOString().slice(0, 10);
}

export function calendarDateRange(start: string, end: string, limit = 366): string[] {
  if (!start || !end || start > end) return [];
  const dates: string[] = [];
  let current = start;
  while (current <= end && dates.length <= limit) {
    dates.push(current);
    current = shiftCalendarDate(current, 1);
  }
  return dates;
}
