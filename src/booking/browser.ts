import { connect } from 'puppeteer-real-browser';
import type { Browser, Page } from 'rebrowser-puppeteer-core';
import { logger } from '../utils/logger';

export type { Page } from 'rebrowser-puppeteer-core';

export interface BrowserSession {
  browser: Browser;
  page: Page;
}

/**
 * Launch browser using puppeteer-real-browser for Cloudflare bypass.
 * This uses a real Chrome instance with anti-detection patches that
 * successfully pass Cloudflare Turnstile managed challenges.
 */
export async function launchBrowser(): Promise<BrowserSession> {
  logger.info('Launching puppeteer-real-browser...');

  const { browser, page } = await connect({
    headless: false,
    turnstile: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--window-size=1920,1080',
    ],
  });

  // Set viewport
  await page.setViewport({ width: 1920, height: 1080 });

  logger.info('Browser launched successfully');
  return { browser, page };
}

export async function closeBrowser(session: BrowserSession): Promise<void> {
  try {
    await session.browser.close();
    logger.info('Browser closed');
  } catch (error) {
    logger.error(`Error closing browser: ${error}`);
  }
}
