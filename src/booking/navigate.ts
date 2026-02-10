import type { Page } from './browser';
import { config } from '../config';
import { logger } from '../utils/logger';
import { humanDelay } from '../utils/retry';
import { handleCloudflare } from './captcha';
import { takeErrorScreenshot } from '../utils/screenshot';
import { formatDate, isTimeInRange, scoreTime } from '../utils/dates';

export interface TeeTime {
  time: string;      // "07:30 AM" format
  time24: string;    // "07:30" format
  holes: string;     // "18" or "9"
  players: string;   // available player count
  price: string;     // price text
  element: any;      // Puppeteer element handle for clicking
}

/**
 * Select the course and configure search parameters on the EZLinks Angular app.
 *
 * Page structure (discovered via debug):
 *   - Date:    #pickerDate (jQuery UI datepicker, ng-model="ec.filterSettings.date")
 *   - Players: #players-button (custom uib-dropdown, options 1-5 as <li><a>)
 *   - Courses: checkboxes #courseName_<name> + "Clear All" / "Select All" links
 *   - Holes:   #holes-button (custom dropdown)
 *   - Tee times auto-load when any filter changes (no search button)
 */
export async function selectCourseAndDate(
  page: Page,
  targetDate: Date
): Promise<void> {
  const dateStr = formatDate(targetDate);
  logger.info(`Selecting course: ${config.course.name}, date: ${dateStr}`);

  try {
    // --- 1. Course Selection ---
    // Click "Clear All" to uncheck all courses
    const clearAll = await page.$('a.search-clear-all');
    if (clearAll) {
      await clearAll.click();
      logger.info('Clicked "Clear All" courses');
      await humanDelay(500, 800);
    }

    // Check only "Rancho Park" (18-hole, value=6204)
    const ranchoCheckbox = await page.$('#courseName_Rancho\\ Park');
    if (ranchoCheckbox) {
      const isChecked = await page.evaluate(
        (el: Element) => (el as HTMLInputElement).checked, ranchoCheckbox
      );
      if (!isChecked) {
        await ranchoCheckbox.click();
        logger.info('Checked "Rancho Park" course');
      }
    } else {
      // Fallback: try clicking by iterating checkboxes
      const checkboxes = await page.$$('input[type="checkbox"]');
      for (const cb of checkboxes) {
        const id = await page.evaluate((el: Element) => el.id, cb);
        if (id === 'courseName_Rancho Park') {
          await cb.click();
          logger.info('Checked "Rancho Park" course (fallback)');
          break;
        }
      }
    }
    await humanDelay(300, 600);

    // --- 2. Players Selection ---
    // Click the players dropdown button, then select "2"
    const playersBtn = await page.$('#players-button');
    if (playersBtn) {
      await playersBtn.click();
      await humanDelay(300, 500);

      // Find the "2" option in the dropdown menu
      const playerOptions = await page.$$('#players-button + ul li a, [aria-labelledby="players-button"] li a');
      for (const opt of playerOptions) {
        const text = await page.evaluate((el: Element) => el.textContent?.trim() || '', opt);
        if (text === String(config.course.numPlayers)) {
          await opt.click();
          logger.info(`Selected ${config.course.numPlayers} players`);
          break;
        }
      }
      await humanDelay(300, 600);
    }

    // --- 3. Date Selection ---
    // Use jQuery UI datepicker API to set the date reliably
    const month = targetDate.getMonth(); // 0-indexed
    const day = targetDate.getDate();
    const year = targetDate.getFullYear();

    await page.evaluate((m: number, d: number, y: number, ds: string) => {
      const $ = (window as any).jQuery || (window as any).$;
      if ($ && $('#pickerDate').length) {
        // Set date via jQuery UI datepicker
        $('#pickerDate').datepicker('setDate', new Date(y, m, d));
        // Trigger Angular change detection
        const el = document.getElementById('pickerDate');
        if (el) {
          const angularEl = (window as any).angular?.element(el);
          if (angularEl) {
            angularEl.val(ds);
            angularEl.triggerHandler('change');
            angularEl.triggerHandler('input');
          }
          // Also dispatch native events
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }, month, day, year, dateStr);

    logger.info(`Set date to ${dateStr}`);
    await humanDelay(1000, 2000);

    logger.info('Course and date selection complete, waiting for tee times to load...');
  } catch (error) {
    await takeErrorScreenshot(page, 'select_course');
    throw error;
  }
}

/**
 * Wait for tee times to load (no search button - they auto-load on filter change).
 */
export async function searchTeeTimes(page: Page): Promise<void> {
  logger.info('Waiting for tee times to load...');

  try {
    // Wait for the loading spinner to appear and then disappear
    // The Angular app shows `.cg-busy` with ng-show="$cgBusyIsActive()"
    await humanDelay(2000, 3000);

    // Wait for loading to finish (up to 30s)
    for (let i = 0; i < 30; i++) {
      const isLoading = await page.evaluate(() => {
        const spinner = document.querySelector('.cg-busy.ng-hide');
        const loadingVisible = document.querySelector('.cg-busy:not(.ng-hide)');
        return !!loadingVisible;
      });
      if (!isLoading) break;
      await new Promise(r => setTimeout(r, 1000));
    }

    await handleCloudflare(page);

    // Check if results loaded
    const resultText = await page.evaluate(() => {
      const el = document.querySelector('[data-ng-bind="ec.teetimeCountReadout()"]');
      return el?.textContent?.trim() || '';
    });
    logger.info(`Search results: ${resultText}`);
  } catch (error) {
    await takeErrorScreenshot(page, 'search');
    throw error;
  }
}

/**
 * Parse available tee times from the results page.
 * Tee times are rendered in <ul class="tee-time-block"> via ng-repeat="t in ec.teetimes".
 */
export async function parseTeeTimes(page: Page): Promise<TeeTime[]> {
  logger.info('Parsing available tee times...');

  const teeTimes: TeeTime[] = [];

  // Get tee time items from the Angular-rendered list
  const timeElements = await page.$$('ul.tee-time-block > li');

  if (timeElements.length > 0) {
    for (const el of timeElements) {
      const text = await page.evaluate((e: Element) => e.textContent || '', el);
      const timeMatch = text.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
      if (timeMatch) {
        const time = timeMatch[1].trim();
        const time24 = convertTo24Hour(time);
        teeTimes.push({
          time,
          time24,
          holes: text.includes('18') ? '18' : '9',
          players: String(config.course.numPlayers),
          price: text.match(/\$[\d.]+/)?.[0] || '',
          element: el,
        });
      }
    }
  }

  // Fallback: try getting tee times from Angular scope directly
  if (teeTimes.length === 0) {
    const angularTeeTimes = await page.evaluate(() => {
      try {
        const el = document.querySelector('[ng-repeat*="ec.teetimes"], .tee-time-block');
        if (!el) return [];
        const scope = (window as any).angular?.element(el)?.scope?.();
        if (!scope?.ec?.teetimes) return [];
        return scope.ec.teetimes.map((t: any) => ({
          time: t.Time || t.time || '',
          courseName: t.CourseName || t.courseName || '',
          price: t.GreenFee || t.Rate || t.price || '',
          holes: t.Holes || t.holes || '',
        }));
      } catch {
        return [];
      }
    });

    if (angularTeeTimes.length > 0) {
      logger.info(`Found ${angularTeeTimes.length} tee times via Angular scope`);
      // Re-map with element handles
      const elements = await page.$$('ul.tee-time-block > li');
      for (let i = 0; i < angularTeeTimes.length; i++) {
        const t = angularTeeTimes[i];
        const timeMatch = t.time.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
        if (timeMatch) {
          const time = timeMatch[1].trim();
          teeTimes.push({
            time,
            time24: convertTo24Hour(time),
            holes: String(t.holes || '18'),
            players: String(config.course.numPlayers),
            price: String(t.price || ''),
            element: elements[i] || null,
          });
        }
      }
    }
  }

  logger.info(`Found ${teeTimes.length} available tee times`);
  for (const t of teeTimes) {
    logger.info(`  ${t.time} (${t.time24}) - ${t.price} - ${t.holes} holes`);
  }
  return teeTimes;
}

/**
 * Filter and rank tee times by preference.
 * First try preferred range, then fallback range.
 */
export function selectBestTime(teeTimes: TeeTime[]): TeeTime | null {
  const { preferredTimeStart, preferredTimeEnd, fallbackTimeStart, fallbackTimeEnd } =
    config.course;

  // Filter to preferred range first
  let candidates = teeTimes.filter((t) =>
    isTimeInRange(t.time24, preferredTimeStart, preferredTimeEnd)
  );

  if (candidates.length === 0) {
    logger.warn(
      `No times in preferred range ${preferredTimeStart}-${preferredTimeEnd}, trying fallback ${fallbackTimeStart}-${fallbackTimeEnd}`
    );
    candidates = teeTimes.filter((t) =>
      isTimeInRange(t.time24, fallbackTimeStart, fallbackTimeEnd)
    );
  }

  if (candidates.length === 0) {
    logger.error('No tee times available in any acceptable range');
    return null;
  }

  // Sort by proximity to ideal time (7:30 AM)
  candidates.sort((a, b) => scoreTime(a.time24) - scoreTime(b.time24));

  const best = candidates[0];
  logger.info(`Best available time: ${best.time} (${best.price})`);
  return best;
}

function convertTo24Hour(time12: string): string {
  const match = time12.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return time12;

  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const period = match[3].toUpperCase();

  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  return `${String(hours).padStart(2, '0')}:${minutes}`;
}
