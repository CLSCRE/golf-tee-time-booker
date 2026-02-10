import type { Page } from './browser';
import { config } from '../config';
import { logger } from '../utils/logger';
import { humanDelay } from '../utils/retry';
import { handleCloudflare } from './captcha';
import { takeErrorScreenshot } from '../utils/screenshot';

/**
 * Navigate to EZLinks site and handle Cloudflare.
 */
export async function navigateToSite(page: Page): Promise<void> {
  logger.info(`Navigating to ${config.ezlinks.url}`);

  await page.goto(config.ezlinks.url, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });

  // Handle Cloudflare challenge if present
  await handleCloudflare(page);

  // Wait for page to fully settle
  await page.waitForNetworkIdle({ timeout: 30000 }).catch(() => {});
  await humanDelay(1000, 2000);

  logger.info('Site loaded successfully');
}

/**
 * Log into EZLinks with Player Card credentials.
 */
export async function login(page: Page): Promise<void> {
  logger.info('Logging in with Player Card credentials...');

  try {
    // Look for a Sign In link (from the screenshot we saw "Sign In" in top right)
    const signInLink = await page.$('a[href*="login"], a[href*="signin"], a[href*="Login"], a[href*="SignIn"]');
    if (signInLink) {
      const linkText = await page.evaluate((el: Element) => el.textContent, signInLink);
      logger.info(`Found sign-in link: "${linkText}"`);
      await signInLink.click();
      await humanDelay(1000, 2000);
      await page.waitForNetworkIdle({ timeout: 15000 }).catch(() => {});
      await handleCloudflare(page);
    } else {
      // Try finding by text content
      const links = await page.$$('a');
      for (const link of links) {
        const text = await page.evaluate((el: Element) => el.textContent?.trim() || '', link);
        if (text.toLowerCase().includes('sign in') || text.toLowerCase().includes('log in')) {
          logger.info(`Found sign-in link by text: "${text}"`);
          await link.click();
          await humanDelay(1000, 2000);
          await page.waitForNetworkIdle({ timeout: 15000 }).catch(() => {});
          await handleCloudflare(page);
          break;
        }
      }
    }

    // Fill in username
    const usernameSelectors = [
      'input[name="username"]', 'input[name="userName"]', 'input[name="email"]',
      'input[id*="user" i]', 'input[id*="login" i]', 'input[id*="User"]',
      'input[placeholder*="username" i]', 'input[placeholder*="card" i]',
      'input[type="text"]',
    ];

    let usernameField = null;
    for (const sel of usernameSelectors) {
      usernameField = await page.$(sel);
      if (usernameField) {
        logger.info(`Found username field via: ${sel}`);
        break;
      }
    }

    if (!usernameField) {
      await takeErrorScreenshot(page, 'no_username_field');
      throw new Error('Username field not found');
    }

    await usernameField.click();
    await humanDelay(200, 500);
    // Clear field and type with human-like speed
    await usernameField.evaluate((el: Element) => { (el as HTMLInputElement).value = ''; });
    await page.keyboard.type(config.ezlinks.username, { delay: 50 + Math.random() * 80 });
    await humanDelay(300, 700);

    // Fill in password
    const passwordField = await page.$('input[type="password"]');
    if (!passwordField) {
      await takeErrorScreenshot(page, 'no_password_field');
      throw new Error('Password field not found');
    }

    await passwordField.click();
    await humanDelay(200, 500);
    await passwordField.evaluate((el: Element) => { (el as HTMLInputElement).value = ''; });
    await page.keyboard.type(config.ezlinks.password, { delay: 50 + Math.random() * 80 });
    await humanDelay(500, 1000);

    // Handle any Turnstile on the login form
    await handleCloudflare(page);

    // Click submit
    const submitSelectors = [
      'button[type="submit"]', 'input[type="submit"]',
    ];

    let submitBtn = null;
    for (const sel of submitSelectors) {
      submitBtn = await page.$(sel);
      if (submitBtn) break;
    }

    // Fallback: find buttons by text
    if (!submitBtn) {
      const buttons = await page.$$('button, input[type="submit"]');
      for (const btn of buttons) {
        const text = await page.evaluate((el: Element) => el.textContent?.trim() || '', btn);
        const value = await page.evaluate((el: Element) => (el as HTMLInputElement).value || '', btn);
        if (
          text.toLowerCase().includes('sign in') ||
          text.toLowerCase().includes('log in') ||
          value.toLowerCase().includes('sign in') ||
          value.toLowerCase().includes('log in')
        ) {
          submitBtn = btn;
          break;
        }
      }
    }

    if (!submitBtn) {
      await takeErrorScreenshot(page, 'no_submit_button');
      throw new Error('Submit button not found');
    }

    await submitBtn.click();
    logger.info('Submit clicked, waiting for login response...');
    await humanDelay(1000, 2000);
    await page.waitForNetworkIdle({ timeout: 20000 }).catch(() => {});
    await handleCloudflare(page);

    // Verify login success
    const loggedIn = await page.evaluate(() => {
      const body = document.body.innerText.toLowerCase();
      return (
        body.includes('welcome') ||
        body.includes('my account') ||
        body.includes('log out') ||
        body.includes('sign out') ||
        body.includes('book a tee time') ||
        body.includes('my reservations')
      );
    });

    if (!loggedIn) {
      const errorText = await page.evaluate(() => {
        const errorEl = document.querySelector('.error, .alert-danger, .login-error, [class*="error"], [role="alert"]');
        return errorEl?.textContent?.trim() || '';
      });

      if (errorText) {
        throw new Error(`Login failed: ${errorText}`);
      }

      logger.warn('Could not confirm login success - proceeding cautiously');
    } else {
      logger.info('Login successful');
    }
  } catch (error) {
    await takeErrorScreenshot(page, 'login');
    throw error;
  }
}
