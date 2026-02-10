import { connect } from 'puppeteer-real-browser';
import { sleep } from './utils/retry';
import fs from 'fs';

async function main() {
  console.log('Launching browser...');
  const { browser, page } = await connect({ headless: false, turnstile: true });
  await page.setViewport({ width: 1920, height: 1080 });

  console.log('Navigating to site...');
  await page.goto('https://cityoflapcp.ezlinksgolf.com/', {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });

  // Wait for Cloudflare
  for (let i = 0; i < 22; i++) {
    await sleep(2000);
    const resolved = await page.evaluate(() => {
      return !document.title.toLowerCase().includes('just a moment');
    });
    if (resolved) { console.log(`Cloudflare resolved after ~${(i + 1) * 2}s`); break; }
  }
  await page.waitForNetworkIdle({ timeout: 30000 }).catch(() => {});
  await sleep(2000);

  // Login
  console.log('Logging in...');
  const links = await page.$$('a');
  for (const link of links) {
    const text = await page.evaluate((el: Element) => el.textContent?.trim() || '', link);
    if (text.toLowerCase().includes('sign in')) {
      await link.click();
      await sleep(2000);
      await page.waitForNetworkIdle({ timeout: 15000 }).catch(() => {});
      break;
    }
  }

  // Wait for Cloudflare again
  for (let i = 0; i < 10; i++) {
    await sleep(2000);
    const resolved = await page.evaluate(() => {
      return !document.title.toLowerCase().includes('just a moment');
    });
    if (resolved) break;
  }

  const usernameField = await page.$('input[type="text"]');
  if (usernameField) {
    await usernameField.click();
    await usernameField.evaluate((el: Element) => { (el as HTMLInputElement).value = ''; });
    await page.keyboard.type('la-164432', { delay: 60 });
    await sleep(300);
  }

  const passwordField = await page.$('input[type="password"]');
  if (passwordField) {
    await passwordField.click();
    await passwordField.evaluate((el: Element) => { (el as HTMLInputElement).value = ''; });
    await page.keyboard.type('Clscre1234567', { delay: 60 });
    await sleep(500);
  }

  const submitBtn = await page.$('button[type="submit"], input[type="submit"]');
  if (submitBtn) {
    await submitBtn.click();
    await sleep(3000);
    await page.waitForNetworkIdle({ timeout: 20000 }).catch(() => {});
  }

  // Wait for Cloudflare again
  for (let i = 0; i < 10; i++) {
    await sleep(2000);
    const resolved = await page.evaluate(() => {
      return !document.title.toLowerCase().includes('just a moment');
    });
    if (resolved) break;
  }
  await sleep(3000);

  console.log('Logged in. Now capturing page structure...');

  // Capture the full HTML of the booking page
  const html = await page.content();
  fs.writeFileSync('debug-booking-page.html', html, 'utf-8');
  console.log('Saved full HTML to debug-booking-page.html');

  // Extract key form elements
  const formInfo = await page.evaluate(() => {
    const info: any = {};

    // Find all inputs
    info.inputs = Array.from(document.querySelectorAll('input')).map(el => ({
      type: el.type,
      name: el.name,
      id: el.id,
      className: el.className,
      value: el.value,
      placeholder: el.placeholder,
    }));

    // Find all selects
    info.selects = Array.from(document.querySelectorAll('select')).map(el => ({
      name: el.name,
      id: el.id,
      className: el.className,
      options: Array.from(el.options).map(o => ({ value: o.value, text: o.text, selected: o.selected })),
    }));

    // Find date-related elements
    info.dateElements = Array.from(document.querySelectorAll('[class*="date" i], [id*="date" i], [class*="calendar" i], [id*="calendar" i], .datepicker, .ui-datepicker')).map(el => ({
      tag: el.tagName,
      id: el.id,
      className: el.className,
      outerHTML: el.outerHTML.substring(0, 300),
    }));

    // Find the players control
    info.playersElements = Array.from(document.querySelectorAll('[id*="player" i], [name*="player" i], [class*="player" i], [id*="golfer" i]')).map(el => ({
      tag: el.tagName,
      id: el.id,
      className: el.className,
      outerHTML: el.outerHTML.substring(0, 300),
    }));

    // Find course checkboxes
    info.courseCheckboxes = Array.from(document.querySelectorAll('input[type="checkbox"]')).map(el => {
      const inp = el as HTMLInputElement;
      return {
        name: inp.name,
        id: inp.id,
        value: inp.value,
        checked: inp.checked,
        label: inp.closest('label')?.textContent?.trim() || inp.nextElementSibling?.textContent?.trim() || '',
      };
    });

    // Find the holes dropdown
    info.holesElements = Array.from(document.querySelectorAll('[id*="hole" i], [name*="hole" i]')).map(el => ({
      tag: el.tagName,
      id: el.id,
      className: el.className,
      outerHTML: el.outerHTML.substring(0, 300),
    }));

    // Find visible text that says "players" or "tee times"
    info.pageText = document.body.innerText.substring(0, 2000);

    // Look for the header showing current selection
    const headerEl = document.querySelector('.search-results-header, [class*="results"], [class*="header"]');
    info.headerText = headerEl?.textContent?.trim() || '';

    return info;
  });

  fs.writeFileSync('debug-form-info.json', JSON.stringify(formInfo, null, 2), 'utf-8');
  console.log('Saved form info to debug-form-info.json');

  console.log('\n=== INPUTS ===');
  for (const inp of formInfo.inputs) {
    console.log(`  <input type="${inp.type}" name="${inp.name}" id="${inp.id}" value="${inp.value}" class="${inp.className}">`);
  }

  console.log('\n=== SELECTS ===');
  for (const sel of formInfo.selects) {
    console.log(`  <select name="${sel.name}" id="${sel.id}"> (${sel.options.length} options)`);
    for (const opt of sel.options) {
      console.log(`    ${opt.selected ? '>>>' : '   '} value="${opt.value}" text="${opt.text}"`);
    }
  }

  console.log('\n=== CHECKBOXES ===');
  for (const cb of formInfo.courseCheckboxes) {
    console.log(`  [${cb.checked ? 'x' : ' '}] name="${cb.name}" id="${cb.id}" value="${cb.value}" label="${cb.label}"`);
  }

  console.log('\n=== PLAYERS ELEMENTS ===');
  for (const el of formInfo.playersElements) {
    console.log(`  <${el.tag}> id="${el.id}" class="${el.className}"`);
  }

  console.log('\n=== DATE ELEMENTS ===');
  for (const el of formInfo.dateElements) {
    console.log(`  <${el.tag}> id="${el.id}" class="${el.className}"`);
  }

  console.log('\n=== PAGE TEXT (first 1000 chars) ===');
  console.log(formInfo.pageText.substring(0, 1000));

  await page.screenshot({ path: 'screenshots/debug-booking-page.png', fullPage: true });
  console.log('\nScreenshot saved');

  await browser.close();
}

main().catch(console.error);
