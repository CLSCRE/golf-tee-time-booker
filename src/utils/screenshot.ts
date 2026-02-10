import type { Page } from '../booking/browser';
import path from 'path';
import fs from 'fs';
import { logger } from './logger';

const SCREENSHOTS_DIR = path.resolve(__dirname, '..', '..', 'screenshots');

function ensureDir(): void {
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }
}

export async function takeScreenshot(
  page: Page,
  label: string
): Promise<string> {
  ensureDir();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${label}_${timestamp}.png`;
  const filepath = path.join(SCREENSHOTS_DIR, filename);

  try {
    await page.screenshot({ path: filepath, fullPage: true });
    logger.info(`Screenshot saved: ${filename}`);
    return filepath;
  } catch (error) {
    logger.error(`Failed to take screenshot "${label}": ${error}`);
    return '';
  }
}

export async function takeErrorScreenshot(
  page: Page,
  stepName: string
): Promise<string> {
  return takeScreenshot(page, `error_${stepName}`);
}
