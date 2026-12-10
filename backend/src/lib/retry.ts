// Calls an async function, and if it throws, tries again — up to `attempts` times in total.
//
// Between attempts it waits the same fixed time:
//   attempts = 3, delayMs = 1000 →  try 1 → wait 1s → try 2 → wait 1s → try 3
// Waiting gives a busy service (e.g. Gemini's "503 high demand") a moment to recover
// instead of hitting it again immediately.
//
// If every attempt fails, the error from the LAST attempt is thrown.

export interface RetryOptions {
  attempts: number;   // total tries, including the first one
  delayMs: number;    // wait between tries (the same every time)
  // Optional callback after each failed attempt that will be retried (used for logging)
  onRetry?: (err: unknown, attempt: number) => void;
}

// <T> is a "generic": withRetry returns whatever type fn returns.
// e.g. if fn returns Promise<string[]>, withRetry also returns Promise<string[]>.
export async function withRetry<T>(
  fn: () => Promise<T>,
  { attempts, delayMs, onRetry }: RetryOptions,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      // `return await` (not just `return`) so a rejection is caught by THIS try/catch
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < attempts) {
        onRetry?.(err, attempt); // ?.() = call it only if it was provided
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError;
}
