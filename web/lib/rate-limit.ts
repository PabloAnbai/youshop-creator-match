type WindowEntry = {
  count: number;
  resetAt: number;
};

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

/**
 * Pluggable rate-limit store contract.
 * Local development and single-instance deploys default to InMemoryRateLimitStore;
 * multi-instance production deployments can supply a distributed store (e.g. Redis/Upstash).
 */
export interface RateLimitStore {
  consume(key: string, now?: number): RateLimitResult | Promise<RateLimitResult>;
  reset?(): void | Promise<void>;
}

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly windows = new Map<string, WindowEntry>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5_000,
  ) {
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      !Number.isFinite(windowMs) ||
      windowMs < 1 ||
      !Number.isInteger(maxKeys) ||
      maxKeys < 1
    ) {
      throw new RangeError("Rate limit, window, and key capacity must be positive values.");
    }
  }

  consume(key: string, now = Date.now()): RateLimitResult {
    const normalizedKey = key.trim() || "unknown";
    let entry = this.windows.get(normalizedKey);

    if (!entry || entry.resetAt <= now) {
      if (this.windows.size >= this.maxKeys) {
        for (const [storedKey, storedWindow] of this.windows) {
          if (storedWindow.resetAt <= now) this.windows.delete(storedKey);
        }
      }

      if (this.windows.size >= this.maxKeys) {
        return { allowed: false, retryAfterSeconds: Math.ceil(this.windowMs / 1000) };
      }

      entry = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(normalizedKey, entry);
    }

    if (entry.count >= this.limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      };
    }

    entry.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(): void {
    this.windows.clear();
  }
}

export function createRateLimiter(limit: number, windowMs: number, maxKeys = 5_000) {
  const store = new InMemoryRateLimitStore(limit, windowMs, maxKeys);
  return function consume(key: string, now = Date.now()): RateLimitResult {
    return store.consume(key, now);
  };
}

export function createAsyncRateLimiter(store: RateLimitStore) {
  return async function consume(key: string, now = Date.now()): Promise<RateLimitResult> {
    return await store.consume(key, now);
  };
}
