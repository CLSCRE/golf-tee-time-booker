import { config } from './config';
import { logger } from './utils/logger';
import { getNextBookingDay, formatDate, getDayOfWeek, isWeekend } from './utils/dates';

export interface ScheduleInfo {
  targetDate: Date;
  targetDayLabel: string;
  targetDateFormatted: string;
  isValid: boolean;
  reason?: string;
}

/**
 * Calculate the booking schedule based on the --day argument.
 * With 9-day advance booking:
 *   Thursday booking → targets Saturday (Thu + 9 = Sat+2 days)
 *   Friday booking → targets Sunday (Fri + 9 = Sun+2 days)
 */
export function calculateSchedule(dayArg: 'saturday' | 'sunday'): ScheduleInfo {
  const { targetDate, dayLabel } = getNextBookingDay(dayArg);
  const targetDow = getDayOfWeek(targetDate);
  const formatted = formatDate(targetDate);

  logger.info(`Target: ${dayLabel} ${formatted} (${targetDow})`);
  logger.info(`Advance days: ${config.course.advanceDays}`);

  // Validate the target date is actually a weekend
  if (!isWeekend(targetDate)) {
    return {
      targetDate,
      targetDayLabel: dayLabel,
      targetDateFormatted: formatted,
      isValid: false,
      reason: `Calculated target date ${formatted} is ${targetDow}, not a weekend day`,
    };
  }

  return {
    targetDate,
    targetDayLabel: dayLabel,
    targetDateFormatted: formatted,
    isValid: true,
  };
}
