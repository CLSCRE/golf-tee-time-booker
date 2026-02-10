import { config } from './config';

async function tryRequest(label: string, params: Record<string, string>) {
  const qs = new URLSearchParams({
    key: config.captcha.apiKey,
    json: '1',
    ...params,
  }).toString();
  const url = `https://2captcha.com/in.php?${qs}`;
  console.log(`\n[${label}]`);
  console.log('Params:', JSON.stringify(params));
  const resp = await fetch(url);
  const text = await resp.text();
  console.log('Response:', text);

  const data = JSON.parse(text);
  if (data.status === 1) {
    console.log('Task submitted! ID:', data.request);
    // Poll for result
    for (let i = 0; i < 24; i++) {
      await new Promise(r => setTimeout(r, 5000));
      const res = await fetch(`https://2captcha.com/res.php?key=${config.captcha.apiKey}&action=get&id=${data.request}&json=1`);
      const resText = await res.text();
      const resData = JSON.parse(resText);
      if (resData.status === 1) {
        console.log('SOLVED! Token:', resData.request.substring(0, 50) + '...');
        return resData.request;
      }
      if (resData.request !== 'CAPCHA_NOT_READY') {
        console.log('Error:', resData);
        return null;
      }
      process.stdout.write('.');
    }
  }
  return null;
}

async function main() {
  const pageurl = 'https://cityoflapcp.ezlinksgolf.com/';
  const sitekey = '0x4AAAAAAAAjq6WYeRDKmebM';

  // Test 1: Standard turnstile
  await tryRequest('Standard Turnstile', {
    method: 'turnstile',
    sitekey,
    pageurl,
  });

  // Test 2: With action=managed (Cloudflare managed challenge)
  await tryRequest('Turnstile + action=managed', {
    method: 'turnstile',
    sitekey,
    pageurl,
    action: 'managed',
  });

  // Test 3: With data param
  await tryRequest('Turnstile + data', {
    method: 'turnstile',
    sitekey,
    pageurl,
    data: '',
  });

  // Test 4: Without trailing slash
  await tryRequest('Turnstile (no trailing slash)', {
    method: 'turnstile',
    sitekey,
    pageurl: 'https://cityoflapcp.ezlinksgolf.com',
  });
}

main();
