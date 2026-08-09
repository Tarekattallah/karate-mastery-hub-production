/**
 * In-memory sliding-window rate limiter for chat operations.
 *
 * Intentionally lightweight — no external dependencies.
 * State resets on server restart (acceptable for serverless cold starts).
 *
 * Usage:
 *   checkRateLimit(userId, "sendMessage");   // throws if over limit
 */

type WindowEntry = { timestamps: number[] };

// Config per operation key
const LIMITS: Record<string, { maxRequests: number; windowMs: number }> = {
  sendMessage: { maxRequests: 5, windowMs: 5_000 },    // 5 msgs / 5 s
  sendChatRequest: { maxRequests: 3, windowMs: 60_000 }, // 3 requests / 1 min
};

// Map<operationKey, Map<userId, WindowEntry>>
const store = new Map<string, Map<string, WindowEntry>>();

/**
 * Check whether `userId` has exceeded the rate limit for `operation`.
 * Throws a descriptive Error if the limit is exceeded.
 * Silently returns if within limit (and records the new timestamp).
 */
export function checkRateLimit(userId: string, operation: keyof typeof LIMITS): void {
  const limit = LIMITS[operation];
  if (!limit) return; // unknown operation — allow

  if (!store.has(operation)) {
    store.set(operation, new Map());
  }
  const opMap = store.get(operation)!;

  const now = Date.now();
  const windowStart = now - limit.windowMs;

  if (!opMap.has(userId)) {
    opMap.set(userId, { timestamps: [] });
  }
  const entry = opMap.get(userId)!;

  // Slide the window — drop timestamps older than windowStart
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  if (entry.timestamps.length >= limit.maxRequests) {
    const retryAfterMs = Math.ceil(entry.timestamps[0] + limit.windowMs - now);
    const retryAfterSec = Math.ceil(retryAfterMs / 1000);
    throw new Error(
      `Rate limit exceeded. Please wait ${retryAfterSec} second${retryAfterSec !== 1 ? "s" : ""} before trying again.`,
    );
  }

  entry.timestamps.push(now);
}
