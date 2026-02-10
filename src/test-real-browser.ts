import { connect } from 'puppeteer-real-browser';

async function main() {
  console.log('Launching puppeteer-real-browser...');

  const { browser, page } = await connect({
    headless: false,
    turnstile: true, // Auto-solve Turnstile
  });

  console.log('Browser launched, navigating to EZLinks...');
  await page.goto('https://cityoflapcp.ezlinksgolf.com/', {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });

  console.log('Page loaded, title:', await page.title());

  // Wait for Cloudflare to resolve (puppeteer-real-browser handles Turnstile)
  console.log('Waiting for Cloudflare challenge to resolve...');
  try {
    await page.waitForFunction(
      () => {
        const title = document.title.toLowerCase();
        return !title.includes('just a moment') && !title.includes('attention required');
      },
      { timeout: 30000 }
    );
    console.log('Cloudflare challenge PASSED!');
    console.log('Page title:', await page.title());

    // Take a screenshot
    await page.screenshot({ path: 'screenshots/real-browser-success.png', fullPage: true });
    console.log('Screenshot saved');

    // Check page content
    const bodyText = await page.evaluate(() => document.body.innerText.substring(0, 500));
    console.log('Page body:', bodyText);
  } catch (e) {
    console.log('Challenge did not resolve:', e);
    await page.screenshot({ path: 'screenshots/real-browser-fail.png', fullPage: true });
  }

  await browser.close();
  console.log('Done');
}

main().catch(console.error);
