import { config } from './config';
import { Solver } from '2captcha-ts';

async function main() {
  console.log('API key:', config.captcha.apiKey ? `${config.captcha.apiKey.substring(0, 8)}... (${config.captcha.apiKey.length} chars)` : 'NOT SET');

  if (!config.captcha.apiKey) {
    console.log('No API key, exiting');
    return;
  }

  const solver = new Solver(config.captcha.apiKey);

  try {
    const balance = await solver.balance();
    console.log('Balance:', balance);
  } catch (e) {
    console.log('Balance check failed:', e);
  }

  // Test actual Turnstile solve
  try {
    console.log('\nTesting Turnstile solve...');
    console.log('pageurl: https://cityoflapcp.ezlinksgolf.com/');
    console.log('sitekey: 0x4AAAAAAAAjq6WYeRDKmebM');

    const result = await solver.cloudflareTurnstile({
      pageurl: 'https://cityoflapcp.ezlinksgolf.com/',
      sitekey: '0x4AAAAAAAAjq6WYeRDKmebM',
    });
    console.log('Result:', result);
  } catch (e) {
    console.log('Turnstile solve failed:', e);
  }
}

main();
