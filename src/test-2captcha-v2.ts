import { config } from './config';
import { launchBrowser, closeBrowser } from './booking/browser';
import { sleep } from './utils/retry';

async function submitTask(apiKey: string, label: string, task: any): Promise<string | null> {
  console.log(`\n=== ${label} ===`);
  console.log('Task:', JSON.stringify(task, null, 2).substring(0, 500));

  const resp = await fetch('https://api.2captcha.com/createTask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientKey: apiKey, task }),
  });
  const data = await resp.json();
  console.log('Response:', JSON.stringify(data, null, 2));

  if (data.errorId === 0 && data.taskId) {
    console.log('Task submitted! Polling...');
    for (let i = 0; i < 30; i++) {
      await sleep(5000);
      const res = await fetch('https://api.2captcha.com/getTaskResult', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey: apiKey, taskId: data.taskId }),
      });
      const result = await res.json();
      if (result.status === 'ready') {
        console.log('SOLVED! Token:', result.solution?.token?.substring(0, 80) + '...');
        return result.solution?.token;
      }
      if (result.status !== 'processing') {
        console.log('Error:', result);
        return null;
      }
      process.stdout.write('.');
    }
    console.log('\nTimeout');
  }
  return null;
}

async function main() {
  const apiKey = config.captcha.apiKey;

  // Extract md and mdrd from raw HTML source
  console.log('Launching browser to extract challenge params from HTML source...');
  const session = await launchBrowser();
  let md = '';
  let mdrd = '';
  let sitekey = '';

  try {
    await session.page.goto('https://cityoflapcp.ezlinksgolf.com/', {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await sleep(3000);

    // Get raw HTML and extract md from script text
    const html = await session.page.content();
    const mdMatch = html.match(/md\s*:\s*'([^']+)'/);
    const mdrdMatch = html.match(/mdrd\s*:\s*'([^']+)'/);
    md = mdMatch?.[1] || '';
    mdrd = mdrdMatch?.[1] || '';

    // Get sitekey from iframe
    for (const frame of session.page.frames()) {
      const url = frame.url();
      if (url.includes('challenges.cloudflare.com')) {
        const match = url.match(/\/(0x[0-9a-zA-Z_-]+)\//);
        if (match) sitekey = match[1];
      }
    }

    console.log('Sitekey:', sitekey);
    console.log('md length:', md.length);
    console.log('mdrd length:', mdrd.length);

    await closeBrowser(session);
  } catch (e) {
    console.error('Browser error:', e);
    await closeBrowser(session);
    return;
  }

  if (!sitekey || !md) {
    console.log('Missing sitekey or md, aborting');
    return;
  }

  // Test 1: action=managed with md as pagedata
  await submitTask(apiKey, 'Managed + md as pagedata', {
    type: 'TurnstileTaskProxyless',
    websiteURL: 'https://cityoflapcp.ezlinksgolf.com/',
    websiteKey: sitekey,
    action: 'managed',
    data: '',
    pagedata: md,
  });

  // Test 2: action=managed with mdrd as pagedata
  await submitTask(apiKey, 'Managed + mdrd as pagedata', {
    type: 'TurnstileTaskProxyless',
    websiteURL: 'https://cityoflapcp.ezlinksgolf.com/',
    websiteKey: sitekey,
    action: 'managed',
    data: '',
    pagedata: mdrd,
  });

  // Test 3: no action, just data and pagedata
  await submitTask(apiKey, 'No action, md as pagedata', {
    type: 'TurnstileTaskProxyless',
    websiteURL: 'https://cityoflapcp.ezlinksgolf.com/',
    websiteKey: sitekey,
    pagedata: md,
  });

  // Test 4: action=interactive
  await submitTask(apiKey, 'action=interactive + md', {
    type: 'TurnstileTaskProxyless',
    websiteURL: 'https://cityoflapcp.ezlinksgolf.com/',
    websiteKey: sitekey,
    action: 'interactive',
    pagedata: md,
  });
}

main();
