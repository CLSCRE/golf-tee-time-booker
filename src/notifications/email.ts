import nodemailer from 'nodemailer';
import fs from 'fs';
import { config } from '../config';
import { logger } from '../utils/logger';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    if (!config.smtp.user || !config.smtp.pass) {
      throw new Error('SMTP credentials not configured. Set SMTP_USER and SMTP_PASS in .env');
    }
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
  }
  return transporter;
}

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{
    filename: string;
    path: string;
  }>;
}

export async function sendEmail(options: EmailOptions): Promise<void> {
  const transport = getTransporter();

  const mailOptions: nodemailer.SendMailOptions = {
    from: `"Golf Tee Time Booker" <${config.smtp.user}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
    attachments: options.attachments?.filter((a) => fs.existsSync(a.path)),
  };

  try {
    const info = await transport.sendMail(mailOptions);
    logger.info(`Email sent: ${info.messageId}`);
  } catch (error) {
    logger.error(`Failed to send email: ${error}`);
    throw error;
  }
}
