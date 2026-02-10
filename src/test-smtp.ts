import nodemailer from 'nodemailer';
import { config } from './config';

async function testSmtp() {
  console.log('=== SMTP Connection Test ===');
  console.log(`User: ${config.smtp.user}`);
  console.log(`Pass length: ${config.smtp.pass.length}`);
  console.log(`Pass (hex): ${Buffer.from(config.smtp.pass).toString('hex')}`);

  // Test 1: service: 'gmail' (lets nodemailer handle host/port/security)
  console.log('\n--- Test 1: service: gmail ---');
  try {
    const t1 = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
    await t1.verify();
    console.log('SUCCESS with service:gmail!');
    await sendTest(t1);
    return;
  } catch (e: any) { console.error('Failed:', e.message.split('\n')[0]); }

  // Test 2: port 465 SSL
  console.log('\n--- Test 2: port 465 SSL ---');
  try {
    const t2 = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
    await t2.verify();
    console.log('SUCCESS with port 465!');
    await sendTest(t2);
    return;
  } catch (e: any) { console.error('Failed:', e.message.split('\n')[0]); }

  // Test 3: port 587 STARTTLS
  console.log('\n--- Test 3: port 587 STARTTLS ---');
  try {
    const t3 = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
    await t3.verify();
    console.log('SUCCESS with port 587!');
    await sendTest(t3);
    return;
  } catch (e: any) { console.error('Failed:', e.message.split('\n')[0]); }

  // Test 4: Try with password including spaces
  console.log('\n--- Test 4: password with spaces ---');
  const passSpaces = config.smtp.pass.replace(/(.{4})/g, '$1 ').trim();
  try {
    const t4 = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: config.smtp.user, pass: passSpaces },
    });
    await t4.verify();
    console.log('SUCCESS with spaces!');
    await sendTest(t4);
    return;
  } catch (e: any) { console.error('Failed:', e.message.split('\n')[0]); }

  console.log('\n=== All methods failed ===');
  console.log('Possible causes:');
  console.log('1. 2-Step Verification may not be enabled on the Google account');
  console.log('   -> Go to https://myaccount.google.com/signinoptions/two-step-verification');
  console.log('2. App Password may not have been generated correctly');
  console.log('   -> Go to https://myaccount.google.com/apppasswords');
  console.log('   -> Select app: "Mail", Select device: "Windows Computer"');
  console.log('   -> Click Generate and copy the EXACT 16-char password shown');
  console.log('3. Account may have security policies blocking SMTP');
}

async function sendTest(transporter: nodemailer.Transporter) {
  console.log('Sending test email...');
  const info = await transporter.sendMail({
    from: `"Golf Booker" <${config.smtp.user}>`,
    to: config.notifyEmail,
    subject: 'Golf Tee Time Booker - SMTP Test OK',
    text: 'If you received this, SMTP notifications are working!',
  });
  console.log(`Email sent! ID: ${info.messageId}`);
}

testSmtp().catch(console.error);
