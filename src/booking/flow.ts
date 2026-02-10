import type { Page } from './browser';
import { config } from '../config';
import { logger } from '../utils/logger';
import { retry, humanDelay } from '../utils/retry';
import { takeErrorScreenshot } from '../utils/screenshot';
import { launchBrowser, closeBrowser, BrowserSession } from './browser';
import { navigateToSite, login } from './auth';
import { selectCourseAndDate, searchTeeTimes, parseTeeTimes, selectBestTime } from './navigate';
import { selectTeeTime, confirmBooking, BookingResult } from './book';

export interface BookingOptions {
  targetDate: Date;
  skipWait: boolean;
  dryRun: boolean;
}

/**
 * Orchestrate the full booking sequence.
 */
export async function runBookingFlow(options: BookingOptions): Promise<BookingResult> {
  let session: BrowserSession | null = null;

  try {
    // Phase 1: Launch browser and authenticate (before 6 AM)
    session = await retry(() => launchBrowser(), 'Browser launch', { maxAttempts: 2 });
    const { page } = session;

    // Navigate to site and handle Cloudflare
    await retry(() => navigateToSite(page), 'Site navigation', { maxAttempts: 3 });

    // Login
    await retry(() => login(page), 'Login', { maxAttempts: 2 });
    logger.info('Pre-flight complete: logged in and ready');

    // Phase 2: Wait for 6:00 AM if needed
    if (!options.skipWait) {
      await waitForBookingWindow();
    }

    // Phase 3: Book the tee time
    const result = await executeBooking(page, options);
    return result;
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    logger.error(`Booking flow failed: ${err.message}`);

    if (session?.page) {
      await takeErrorScreenshot(session.page, 'flow_fatal');
    }

    return {
      success: false,
      confirmationNumber: '',
      time: '',
      date: '',
      course: config.course.name,
      screenshotPath: '',
      error: err.message,
    };
  } finally {
    if (session) {
      await closeBrowser(session);
    }
  }
}

async function executeBooking(page: Page, options: BookingOptions): Promise<BookingResult> {
  // Select course, date, and search
  await selectCourseAndDate(page, options.targetDate);
  await humanDelay(500, 1000);
  await searchTeeTimes(page);

  // Parse and select best time
  const teeTimes = await parseTeeTimes(page);
  if (teeTimes.length === 0) {
    throw new Error('No tee times found in search results');
  }

  const bestTime = selectBestTime(teeTimes);
  if (!bestTime) {
    throw new Error('No tee times in acceptable time range');
  }

  // Select the tee time and confirm
  await selectTeeTime(page, bestTime);
  const result = await confirmBooking(page, options.dryRun);

  if (!result.time) result.time = bestTime.time;
  if (!result.date) {
    const d = options.targetDate;
    result.date = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  }

  return result;
}

/**
 * Wait for exactly 6:00:00 AM Pacific.
 * Uses coarse sleep until 2s before, then tight polling.
 */
async function waitForBookingWindow(): Promise<void> {
  const target = getNext6AM();
  const now = Date.now();
  const msUntil = target.getTime() - now;

  if (msUntil <= 0) {
    logger.info('Booking window already open, proceeding immediately');
    return;
  }

  logger.info(`Waiting for 6:00 AM Pacific (${Math.round(msUntil / 1000)}s from now)...`);

  // Coarse sleep until 2 seconds before target
  const coarseSleepMs = msUntil - 2000;
  if (coarseSleepMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, coarseSleepMs));
  }

  // Tight polling loop for precision timing
  logger.info('Entering precision timing loop...');
  while (Date.now() < target.getTime()) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  logger.info('6:00 AM reached — GO!');
}

function getNext6AM(): Date {
  // Get current time in Pacific
  const nowStr = new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' });
  const now = new Date(nowStr);

  const target = new Date(now);
  target.setHours(6, 0, 0, 0);

  // If it's already past 6 AM today, target tomorrow
  if (now >= target) {
    target.setDate(target.getDate() + 1);
  }

  // Convert back to system time for setTimeout comparison
  // We need the UTC equivalent of this Pacific time
  const pacificOffset = getPacificOffsetMs();
  const targetUTC = new Date(target.getTime() + pacificOffset);

  return targetUTC;
}

function getPacificOffsetMs(): number {
  const now = new Date();
  const utcStr = now.toLocaleString('en-US', { timeZone: 'UTC' });
  const pacificStr = now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' });
  return new Date(utcStr).getTime() - new Date(pacificStr).getTime();
}

/**
 * Test login only (no booking).
 */
export async function testLogin(): Promise<boolean> {
  let session: BrowserSession | null = null;
  try {
    session = await launchBrowser();
    await navigateToSite(session.page);
    await login(session.page);
    logger.info('Login test PASSED');
    return true;
  } catch (error) {
    logger.error(`Login test FAILED: ${error}`);
    return false;
  } finally {
    if (session) await closeBrowser(session);
  }
}
