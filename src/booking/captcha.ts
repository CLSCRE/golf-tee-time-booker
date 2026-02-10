import type { Page } from './browser';
import { logger } from '../utils/logger';
import { sleep } from '../utils/retry';

/**
 * Handle Cloudflare challenge page if present.
 *
 * With puppeteer-real-browser (turnstile: true), Cloudflare challenges
 * are handled automatically. This function just waits for the challenge
 * to resolve, with increasing timeouts.
 */
export async function handleCloudflare(page: Page): Promise<boolean> {
  const isChallengePage = await page.evaluate(() => {
    const title = document.title.toLowerCase();
    const body = document.body?.innerText?.toLowerCase() || '';
    return (
      title.includes('just a moment') ||
      title.includes('attention required') ||
      body.includes('checking your browser') ||
      body.includes('verify you are human') ||
      body.includes('completing the action below')
    );
  });

  if (!isChallengePage) {
    return false;
  }

  logger.info('Cloudflare challenge detected, waiting for auto-resolution...');

  // puppeteer-real-browser with turnstile:true handles this automatically.
  // We just need to wait for the page to transition.
  // Wait up to 45 seconds total, checking every 2 seconds.
  for (let i = 0; i < 22; i++) {
    await sleep(2000);

    const resolved = await page.evaluate(() => {
      const title = document.title.toLowerCase();
      const body = document.body?.innerText?.toLowerCase() || '';
      return (
        !title.includes('just a moment') &&
        !title.includes('attention required') &&
        !body.includes('verify you are human') &&
        !body.includes('completing the action below')
      );
    });

    if (resolved) {
      logger.info(`Cloudflare challenge resolved after ~${(i + 1) * 2}s`);
      return true;
    }
  }

  logger.error('Cloudflare challenge did not resolve within 45s');
  return false;
}
