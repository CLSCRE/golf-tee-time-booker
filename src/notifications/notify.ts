import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { logger } from '../utils/logger';
import { sendEmail } from './email';
import { sendPush } from './push';
import { BookingResult } from '../booking/book';

const RESULTS_DIR = path.resolve(__dirname, '..', '..', 'results');

/**
 * Notify about booking result via all available channels:
 * 1. File (always) - saved to results/ folder
 * 2. Push notification (ntfy.sh) - if NTFY_TOPIC configured
 * 3. Email (Gmail) - if SMTP configured and working
 */
export async function notifyBookingResult(result: BookingResult): Promise<void> {
  // 1. Always save result to a local file
  saveResultToFile(result);

  // 2. Push notification (ntfy.sh - most reliable, no auth issues)
  try {
    if (result.success) {
      await sendPush(
        `Tee Time Booked!`,
        `${result.course}\n${result.date} ${result.time}\nConfirmation: ${result.confirmationNumber}\nPlayers: ${config.course.numPlayers}`,
        3
      );
    } else {
      await sendPush(
        `Booking FAILED`,
        `${result.course}\n${result.error || 'Unknown error'}`,
        5
      );
    }
  } catch (error) {
    logger.error(`Push notification failed: ${error}`);
  }

  // 3. Email (optional, may fail if Gmail App Password not configured)
  if (config.notifyEmail && config.smtp.user && config.smtp.pass) {
    try {
      if (result.success) {
        await sendSuccessEmail(result);
      } else {
        await sendFailureEmail(result);
      }
    } catch (error) {
      logger.error(`Email notification failed: ${error}`);
      logger.info('Booking result was saved to results/ folder and sent via push');
    }
  }
}

function saveResultToFile(result: BookingResult): void {
  try {
    if (!fs.existsSync(RESULTS_DIR)) {
      fs.mkdirSync(RESULTS_DIR, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const status = result.success ? 'SUCCESS' : 'FAILED';
    const filename = `booking_${status}_${timestamp}.txt`;
    const filepath = path.join(RESULTS_DIR, filename);

    const content = [
      `=== Booking ${status} ===`,
      `Timestamp: ${new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })}`,
      `Course: ${result.course}`,
      `Date: ${result.date || 'N/A'}`,
      `Time: ${result.time || 'N/A'}`,
      `Confirmation #: ${result.confirmationNumber || 'N/A'}`,
      `Players: ${config.course.numPlayers}`,
      result.error ? `Error: ${result.error}` : '',
      result.screenshotPath ? `Screenshot: ${result.screenshotPath}` : '',
    ].filter(Boolean).join('\n');

    fs.writeFileSync(filepath, content, 'utf-8');
    logger.info(`Result saved: ${filepath}`);
  } catch (error) {
    logger.error(`Failed to save result file: ${error}`);
  }
}

async function sendSuccessEmail(result: BookingResult): Promise<void> {
  const subject = `Tee Time Booked: ${result.course} - ${result.date} ${result.time}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2e7d32;">Tee Time Confirmed!</h2>
      <table style="border-collapse: collapse; width: 100%;">
        <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Course</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${result.course}</td></tr>
        <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Date</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${result.date}</td></tr>
        <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Time</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${result.time}</td></tr>
        <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Confirmation #</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${result.confirmationNumber}</td></tr>
        <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Players</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${config.course.numPlayers}</td></tr>
      </table>
    </div>
  `;

  await sendEmail({
    to: config.notifyEmail,
    subject,
    html,
    attachments: result.screenshotPath ? [{ filename: 'confirmation.png', path: result.screenshotPath }] : [],
  });
  logger.info('Success email sent');
}

async function sendFailureEmail(result: BookingResult): Promise<void> {
  const subject = `Tee Time Booking FAILED: ${result.course}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #c62828;">Booking Failed</h2>
      <p><strong>Course:</strong> ${result.course}</p>
      <p><strong>Target Date:</strong> ${result.date || 'N/A'}</p>
      <p><strong>Error:</strong> ${result.error || 'Unknown error'}</p>
    </div>
  `;

  await sendEmail({
    to: config.notifyEmail,
    subject,
    html,
    attachments: result.screenshotPath ? [{ filename: 'error.png', path: result.screenshotPath }] : [],
  });
  logger.info('Failure email sent');
}
