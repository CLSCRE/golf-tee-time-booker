import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

function required(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required env var: ${key}`);
  return val;
}

function optional(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

export const config = {
  ezlinks: {
    url: 'https://cityoflapcp.ezlinksgolf.com/',
    username: required('EZLINKS_USERNAME'),
    password: required('EZLINKS_PASSWORD'),
  },
  course: {
    name: optional('COURSE_NAME', 'Rancho Park Golf Course'),
    preferredTimeStart: optional('PREFERRED_TIME_START', '07:00'),
    preferredTimeEnd: optional('PREFERRED_TIME_END', '08:00'),
    fallbackTimeStart: optional('FALLBACK_TIME_START', '06:30'),
    fallbackTimeEnd: optional('FALLBACK_TIME_END', '08:30'),
    numPlayers: parseInt(optional('NUM_PLAYERS', '2'), 10),
    advanceDays: parseInt(optional('ADVANCE_DAYS', '9'), 10),
  },
  captcha: {
    apiKey: optional('TWOCAPTCHA_API_KEY', ''),
  },
  smtp: {
    host: optional('SMTP_HOST', 'smtp.gmail.com'),
    port: parseInt(optional('SMTP_PORT', '587'), 10),
    user: optional('SMTP_USER', ''),
    pass: optional('SMTP_PASS', ''),
  },
  notifyEmail: optional('NOTIFY_EMAIL', ''),
  ntfyTopic: optional('NTFY_TOPIC', ''),
};
