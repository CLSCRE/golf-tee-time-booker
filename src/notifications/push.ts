import { config } from '../config';
import { logger } from '../utils/logger';

/**
 * Send a push notification via ntfy.sh (free, no signup).
 *
 * Subscribe at: https://ntfy.sh/golf-booker-3ba41ba7
 * Or install the ntfy app on your phone and subscribe to the topic.
 */
export async function sendPush(title: string, message: string, priority: number = 3): Promise<void> {
  const topic = config.ntfyTopic;
  if (!topic) {
    logger.info('Push notifications not configured (NTFY_TOPIC not set)');
    return;
  }

  try {
    const resp = await fetch(`https://ntfy.sh/${topic}`, {
      method: 'POST',
      headers: {
        'Title': title,
        'Priority': String(priority),
        'Tags': priority >= 4 ? 'golf,warning' : 'golf,white_check_mark',
      },
      body: message,
    });

    if (resp.ok) {
      logger.info(`Push notification sent to ntfy.sh/${topic}`);
    } else {
      logger.error(`Push notification failed: ${resp.status} ${resp.statusText}`);
    }
  } catch (error) {
    logger.error(`Push notification error: ${error}`);
  }
}
