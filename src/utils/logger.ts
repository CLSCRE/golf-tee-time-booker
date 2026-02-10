import winston from 'winston';
import path from 'path';

const SENSITIVE_PATTERNS = [
  /password[=:]\s*\S+/gi,
  /EZLINKS_PASSWORD[=:]\s*\S+/gi,
  /SMTP_PASS[=:]\s*\S+/gi,
  /TWOCAPTCHA_API_KEY[=:]\s*\S+/gi,
];

const redactFormat = winston.format((info) => {
  if (typeof info.message === 'string') {
    for (const pattern of SENSITIVE_PATTERNS) {
      info.message = (info.message as string).replace(pattern, (match: string) => {
        const eqIdx = match.search(/[=:]/);
        return match.substring(0, eqIdx + 1) + ' [REDACTED]';
      });
    }
  }
  return info;
});

export const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    redactFormat(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.printf(({ timestamp, level, message }) => {
      return `${timestamp} [${level.toUpperCase()}] ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({
      filename: path.resolve(__dirname, '..', '..', 'booker.log'),
      maxsize: 5 * 1024 * 1024,
      maxFiles: 3,
    }),
  ],
});
