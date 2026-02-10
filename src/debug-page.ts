import { launchBrowser, closeBrowser } from './booking/browser';
import { sleep } from './utils/retry';
import fs from 'fs';
import path from 'path';

async function main() {
  const session = await launchBrowser();
  const { page } = session;

  try {
    await page.goto('https://cityoflapcp.ezlinksgolf.com/', {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });

    await sleep(5000);

    // Dump main page HTML
    const html = await page.content();
    const htmlPath = path.resolve(__dirname, '..', 'debug-page.html');
    fs.writeFileSync(htmlPath, html);
    console.log(`Main page HTML saved to ${htmlPath} (${html.length} chars)`);

    // List all frames
    const frames = page.frames();
    console.log(`\nFound ${frames.length} frames:`);
    for (const frame of frames) {
      console.log(`  - ${frame.url()}`);
    }

    // Try to find sitekey in various places
    console.log('\nSearching for sitekey...');
    const sitekey = await page.evaluate(() => {
      const results: string[] = [];

      // Check all elements with data-sitekey
      document.querySelectorAll('[data-sitekey]').forEach((el) => {
        results.push(`Found data-sitekey on <${el.tagName}>: ${el.getAttribute('data-sitekey')}`);
      });

      // Check for cf-turnstile class
      document.querySelectorAll('[class*="turnstile"], [id*="turnstile"]').forEach((el) => {
        results.push(`Found turnstile element: <${el.tagName}> class="${el.className}" id="${el.id}"`);
        for (const attr of Array.from(el.attributes)) {
          results.push(`  attr: ${attr.name}="${attr.value}"`);
        }
      });

      // Check all iframes
      document.querySelectorAll('iframe').forEach((el) => {
        results.push(`Found iframe: src="${el.src}" id="${el.id}" class="${el.className}"`);
      });

      // Look in script tags
      Array.from(document.querySelectorAll('script')).forEach((script, i) => {
        const text = script.textContent || '';
        if (text.includes('turnstile') || text.includes('sitekey') || text.includes('challenge')) {
          results.push(`Script[${i}] contains relevant keywords. Snippet: ${text.substring(0, 300)}`);
        }
      });

      return results;
    });

    for (const line of sitekey) {
      console.log(`  ${line}`);
    }

    // Check iframe content for sitekey
    for (const frame of frames) {
      if (frame.url().includes('challenges') || frame.url().includes('turnstile')) {
        console.log(`\nChecking iframe: ${frame.url()}`);
        try {
          const iframeHtml = await frame.content();
          console.log(`  HTML length: ${iframeHtml.length}`);
          const iframePath = path.resolve(__dirname, '..', 'debug-iframe.html');
          fs.writeFileSync(iframePath, iframeHtml);
          console.log(`  Saved to ${iframePath}`);

          // Extract sitekey from iframe URL
          const url = frame.url();
          const kMatch = url.match(/[?&]k=([^&]+)/);
          if (kMatch) {
            console.log(`  SITEKEY from URL param: ${kMatch[1]}`);
          }
        } catch (e) {
          console.log(`  Could not read iframe content: ${e}`);
        }
      }
    }
  } finally {
    await closeBrowser(session);
  }
}

main().catch(console.error);
