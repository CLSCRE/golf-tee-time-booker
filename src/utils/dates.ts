/**
 * Date utilities for calculating booking target dates.
 * All calculations use America/Los_Angeles (Pacific Time).
 */

const PACIFIC_TZ = 'America/Los_Angeles';

export function nowPacific(): Date {
  return new Date(new Date().toLocaleString('en-US', { timeZone: PACIFIC_TZ }));
}

export function getTargetDate(advanceDays: number): Date {
  const now = nowPacific();
  const target = new Date(now);
  target.setDate(target.getDate() + advanceDays);
  target.setHours(0, 0, 0, 0);
  return target;
}

export function getDayOfWeek(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', timeZone: PACIFIC_TZ });
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6; // Sunday = 0, Saturday = 6
}

export function formatDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const year = date.getFullYear();
  return `${month}/${day}/${year}`;
}

export function formatDateISO(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const year = date.getFullYear();
  return `${year}-${month}-${day}`;
}

/**
 * Parse a time string like "07:30" into { hours, minutes }.
 */
export function parseTime(time: string): { hours: number; minutes: number } {
  const [hours, minutes] = time.split(':').map(Number);
  return { hours, minutes };
}

/**
 * Check if a time string falls within a range (inclusive).
 * All times in "HH:MM" format.
 */
export function isTimeInRange(time: string, start: string, end: string): boolean {
  const t = timeToMinutes(time);
  return t >= timeToMinutes(start) && t <= timeToMinutes(end);
}

function timeToMinutes(time: string): number {
  const { hours, minutes } = parseTime(time);
  return hours * 60 + minutes;
}

/**
 * Score a tee time by proximity to the ideal time (7:30 AM).
 * Lower score = better.
 */
export function scoreTime(time: string, idealTime: string = '07:30'): number {
  return Math.abs(timeToMinutes(time) - timeToMinutes(idealTime));
}

export function getNextBookingDay(dayArg: 'saturday' | 'sunday'): {
  targetDate: Date;
  bookOnDate: Date;
  dayLabel: string;
} {
  const now = nowPacific();
  const today = now.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat

  // For Saturday booking: we book on Thursday (day 4), target = Thursday + 9 = Saturday
  // For Sunday booking: we book on Friday (day 5), target = Friday + 9 = Sunday
  const bookDay = dayArg === 'saturday' ? 4 : 5; // Thursday or Friday
  let daysUntilBook = (bookDay - today + 7) % 7;
  if (daysUntilBook === 0) daysUntilBook = 0; // Today is the book day

  const bookOnDate = new Date(now);
  bookOnDate.setDate(bookOnDate.getDate() + daysUntilBook);
  bookOnDate.setHours(5, 58, 0, 0);

  const targetDate = new Date(bookOnDate);
  targetDate.setDate(targetDate.getDate() + 9);
  targetDate.setHours(0, 0, 0, 0);

  return {
    targetDate,
    bookOnDate,
    dayLabel: dayArg.charAt(0).toUpperCase() + dayArg.slice(1),
  };
}
