import type { Page } from './browser';
import { logger } from '../utils/logger';
import { humanDelay } from '../utils/retry';
import { handleCloudflare } from './captcha';
import { takeScreenshot, takeErrorScreenshot } from '../utils/screenshot';
import { TeeTime } from './navigate';

export interface BookingResult {
  success: boolean;
  confirmationNumber: string;
  time: string;
  date: string;
  course: string;
  screenshotPath: string;
  error?: string;
}

/**
 * Click on the selected tee time to begin booking.
 * Clicks the "VIEW" button on the tee time card.
 */
export async function selectTeeTime(page: Page, teeTime: TeeTime): Promise<void> {
  logger.info(`Selecting tee time: ${teeTime.time}`);

  try {
    // Click the "VIEW" button within the tee time card
    const viewBtn = await teeTime.element.$('button, a, input[type="submit"], .book-btn');
    if (viewBtn) {
      await viewBtn.click();
    } else {
      await teeTime.element.click();
    }

    await humanDelay(1000, 2000);
    await page.waitForNetworkIdle({ timeout: 20000 }).catch(() => {});
    await handleCloudflare(page);

    logger.info('Tee time selected, "Choose Options" modal should be open...');
  } catch (error) {
    await takeErrorScreenshot(page, 'select_time');
    throw error;
  }
}

/**
 * Confirm the booking through the EZLinks multi-step flow:
 *
 * Step 1: "CHOOSE OPTION(S)" modal with CONTINUE button
 *   - Shows: course, date, time, price, deposit info, # players
 *   - Has a CONTINUE button to proceed
 *
 * Step 2: Final booking/payment page
 *   - Confirm button to finalize the reservation
 *
 * In dry-run mode, stops after clicking CONTINUE (before final confirm).
 */
export async function confirmBooking(
  page: Page,
  dryRun: boolean = false
): Promise<BookingResult> {
  logger.info('On "Choose Options" modal...');

  try {
    await humanDelay(1000, 2000);

    // --- Step 1: Click CONTINUE on the "Choose Options" modal ---
    let continueBtn = await findButtonByText(page, ['continue']);
    if (!continueBtn) {
      // Try standard selectors
      continueBtn = await page.$('button.btn-default, .modal button, .confirm-modal button');
    }

    if (!continueBtn) {
      await takeErrorScreenshot(page, 'no_continue_button');
      throw new Error('CONTINUE button not found on "Choose Options" modal');
    }

    if (dryRun) {
      logger.info('DRY RUN: Would click CONTINUE and proceed to booking. Stopping.');
      const screenshotPath = await takeScreenshot(page, 'dry_run_confirmation');
      return {
        success: true,
        confirmationNumber: 'DRY-RUN',
        time: '',
        date: '',
        course: 'Rancho Park Golf Course',
        screenshotPath,
      };
    }

    // Click CONTINUE
    await continueBtn.click();
    logger.info('Clicked CONTINUE, waiting for booking page...');
    await humanDelay(1000, 2000);
    await page.waitForNetworkIdle({ timeout: 20000 }).catch(() => {});
    await handleCloudflare(page);

    // --- Step 2: Final booking confirmation ---
    await humanDelay(1000, 2000);

    // Take a pre-confirmation screenshot
    await takeScreenshot(page, 'pre_confirm');

    // Check for any terms/conditions checkboxes
    const termsCheckbox = await page.$(
      'input[type="checkbox"][id*="terms" i], input[type="checkbox"][id*="agree" i], input[type="checkbox"][name*="terms" i]'
    );
    if (termsCheckbox) {
      const isChecked = await page.evaluate(
        (el: Element) => (el as HTMLInputElement).checked, termsCheckbox
      );
      if (!isChecked) {
        await termsCheckbox.click();
        await humanDelay(300, 600);
      }
    }

    // Find the final confirm/book button
    let confirmBtn = await page.$(
      'input[type="submit"][value*="Confirm" i], input[type="submit"][value*="Book" i], #confirmButton, .confirm-btn'
    );

    if (!confirmBtn) {
      confirmBtn = await findButtonByText(page, ['confirm', 'book', 'complete', 'submit', 'pay', 'reserve']);
    }

    if (!confirmBtn) {
      await takeErrorScreenshot(page, 'no_confirm_button');
      throw new Error('Final Confirm/Book button not found');
    }

    await confirmBtn.click();
    logger.info('Final confirm button clicked, waiting for booking result...');

    await page.waitForNetworkIdle({ timeout: 30000 }).catch(() => {});
    await handleCloudflare(page);
    await humanDelay(2000, 3000);

    // Extract confirmation details
    const result = await extractConfirmation(page);
    result.screenshotPath = await takeScreenshot(page, 'booking_confirmation');

    return result;
  } catch (error) {
    await takeErrorScreenshot(page, 'confirm_booking');
    throw error;
  }
}

async function findButtonByText(page: Page, keywords: string[]): Promise<any> {
  const buttons = await page.$$('button, input[type="submit"], a.btn');
  for (const btn of buttons) {
    const text = await page.evaluate((el: Element) => {
      const textContent = el.textContent?.trim() || '';
      const value = (el as HTMLInputElement).value || '';
      return (textContent + ' ' + value).toLowerCase();
    }, btn);
    if (keywords.some((kw) => text.includes(kw))) {
      return btn;
    }
  }
  return null;
}

async function extractConfirmation(page: Page): Promise<BookingResult> {
  const pageText = await page.evaluate(() => document.body.innerText);
  const pageTextLower = pageText.toLowerCase();

  // Check for success indicators
  const isSuccess =
    pageTextLower.includes('confirmation') ||
    pageTextLower.includes('confirmed') ||
    pageTextLower.includes('booked') ||
    pageTextLower.includes('reservation') ||
    pageTextLower.includes('thank you');

  // Try to extract confirmation number
  const confNumMatch = pageText.match(
    /(?:confirmation|booking|reservation)\s*(?:#|number|no\.?|:)\s*([A-Z0-9-]+)/i
  );
  const confirmationNumber = confNumMatch?.[1] || 'UNKNOWN';

  // Extract time
  const timeMatch = pageText.match(/(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
  const time = timeMatch?.[1] || '';

  // Extract date
  const dateMatch = pageText.match(
    /(\d{1,2}\/\d{1,2}\/\d{2,4})|(\w+\s+\d{1,2},?\s+\d{4})/
  );
  const date = dateMatch?.[0] || '';

  if (isSuccess) {
    logger.info(`Booking confirmed! Confirmation #: ${confirmationNumber}`);
  } else {
    // Check for error messages
    const errorEl = await page.$(
      '.error, .alert-danger, .alert-error, [class*="error"], [role="alert"]'
    );
    const errorText = errorEl
      ? await page.evaluate((el: Element) => el.textContent?.trim() || '', errorEl)
      : '';

    logger.error(`Booking may have failed. Page text snippet: ${pageText.substring(0, 200)}`);

    return {
      success: false,
      confirmationNumber: '',
      time,
      date,
      course: 'Rancho Park Golf Course',
      screenshotPath: '',
      error: errorText || 'Could not confirm booking success',
    };
  }

  return {
    success: isSuccess,
    confirmationNumber,
    time,
    date,
    course: 'Rancho Park Golf Course',
    screenshotPath: '',
  };
}
