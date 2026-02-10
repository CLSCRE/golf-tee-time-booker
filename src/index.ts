import { Command } from 'commander';
import { config } from './config';
import { logger } from './utils/logger';
import { calculateSchedule } from './scheduler';
import { runBookingFlow, testLogin } from './booking/flow';
import { notifyBookingResult } from './notifications/notify';

const program = new Command();

program
  .name('golf-booker')
  .description('Automated tee time booking for Rancho Park Golf Course')
  .version('1.0.0');

program
  .option('--day <day>', 'Target day: saturday or sunday', 'saturday')
  .option('--target-date <date>', 'Override target date (MM/DD/YYYY) for testing')
  .option('--skip-wait', 'Skip waiting for 6:00 AM (for testing)', false)
  .option('--dry-run', 'Run full flow but stop before final booking click', false)
  .option('--test-login', 'Test login only', false)
  .option('--test-captcha', 'Test captcha solving only', false)
  .action(async (opts) => {
    const startTime = Date.now();

    logger.info('=== Golf Tee Time Booker ===');
    logger.info(`Course: ${config.course.name}`);
    logger.info(`Players: ${config.course.numPlayers}`);
    logger.info(`Preferred time: ${config.course.preferredTimeStart} - ${config.course.preferredTimeEnd}`);

    try {
      // Test login mode
      if (opts.testLogin) {
        logger.info('Running login test...');
        const success = await testLogin();
        process.exit(success ? 0 : 1);
      }

      // Test captcha mode
      if (opts.testCaptcha) {
        logger.info('Running captcha test...');
        const { Solver } = await import('2captcha-ts');
        if (!config.captcha.apiKey) {
          logger.error('TWOCAPTCHA_API_KEY not set');
          process.exit(1);
        }
        const solver = new Solver(config.captcha.apiKey);
        const balance = await solver.balance();
        logger.info(`2Captcha balance: $${balance}`);
        logger.info('Captcha service connection OK');
        process.exit(0);
      }

      // Determine target date
      let targetDate: Date;
      let targetLabel: string;

      if (opts.targetDate) {
        // Manual date override for testing
        const parts = opts.targetDate.split('/');
        if (parts.length !== 3) {
          logger.error(`Invalid --target-date format: "${opts.targetDate}". Use MM/DD/YYYY.`);
          process.exit(1);
        }
        targetDate = new Date(parseInt(parts[2]), parseInt(parts[0]) - 1, parseInt(parts[1]));
        targetLabel = opts.targetDate;
        logger.info(`Manual target date: ${targetLabel}`);
      } else {
        // Validate day argument
        const day = opts.day.toLowerCase();
        if (day !== 'saturday' && day !== 'sunday') {
          logger.error(`Invalid --day value: "${opts.day}". Must be "saturday" or "sunday".`);
          process.exit(1);
        }

        // Calculate target date
        const schedule = calculateSchedule(day as 'saturday' | 'sunday');
        if (!schedule.isValid) {
          logger.error(`Schedule validation failed: ${schedule.reason}`);
          process.exit(1);
        }
        targetDate = schedule.targetDate;
        targetLabel = `${schedule.targetDayLabel} ${schedule.targetDateFormatted}`;
      }

      logger.info(`Booking target: ${targetLabel}`);
      if (opts.skipWait) logger.info('Skip-wait mode: will not wait for 6 AM');
      if (opts.dryRun) logger.info('Dry-run mode: will not finalize booking');

      // Run the booking flow
      const result = await runBookingFlow({
        targetDate,
        skipWait: opts.skipWait,
        dryRun: opts.dryRun,
      });

      // Notify
      await notifyBookingResult(result);

      // Summary
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      if (result.success) {
        logger.info(`=== BOOKING SUCCESS === (${elapsed}s)`);
        logger.info(`Confirmation: ${result.confirmationNumber}`);
        logger.info(`Time: ${result.time} on ${result.date}`);
      } else {
        logger.error(`=== BOOKING FAILED === (${elapsed}s)`);
        logger.error(`Error: ${result.error}`);
        process.exit(1);
      }
    } catch (error) {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      logger.error(`Fatal error after ${elapsed}s: ${error}`);
      process.exit(1);
    }
  });

program.parse();
