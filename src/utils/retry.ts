import { logger } from './logger';

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  onRetry?: (attempt: number, error: Error) => void;
}

const DEFAULT_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

/**
 * Retry a function with exponential backoff + jitter.
 */
export async function retry<T>(
  fn: () => Promise<T>,
  label: string,
  opts: Partial<RetryOptions> = {}
): Promise<T> {
  const options = { ...DEFAULT_OPTIONS, ...opts };

  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      if (attempt === options.maxAttempts) {
        logger.error(`${label}: All ${options.maxAttempts} attempts failed. Last error: ${err.message}`);
        throw err;
      }

      const delay = Math.min(
        options.baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 500,
        options.maxDelayMs
      );

      logger.warn(`${label}: Attempt ${attempt}/${options.maxAttempts} failed: ${err.message}. Retrying in ${Math.round(delay)}ms...`);
      options.onRetry?.(attempt, err);

      await sleep(delay);
    }
  }

  throw new Error('Unreachable');
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Human-like random delay between min and max milliseconds.
 */
export function humanDelay(minMs: number = 500, maxMs: number = 2000): Promise<void> {
  const delay = minMs + Math.random() * (maxMs - minMs);
  return sleep(delay);
}
