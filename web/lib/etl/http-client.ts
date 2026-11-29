// Server-side HTTP client utilities for ETL providers:
// native async fetch, timeout, Exponential Backoff with Jitter, bounded concurrency, and TTL cache.

export type RetryOptions = {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
  retryableStatuses?: ReadonlySet<number>;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

const DEFAULT_RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null, maxDelayMs: number): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1_000), maxDelayMs);
  }
  const targetDateMs = Date.parse(headerValue);
  if (Number.isFinite(targetDateMs)) {
    const delta = targetDateMs - Date.now();
    if (delta >= 0) return Math.min(delta, maxDelayMs);
  }
  return null;
}

export function computeBackoffDelayMs(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  random: () => number = Math.random,
): number {
  const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.floor(exponential * (0.5 + random() * 0.5));
  return Math.max(1, Math.min(maxDelayMs, jitter));
}

/**
 * Executes an async HTTP request with timeout and Exponential Backoff + Jitter
 * for transient failures (HTTP 429, 5xx, and transient network errors).
 * Non-transient 4xx errors (400, 401, 403, 404) are returned immediately without retry.
 */
export async function fetchWithRetry(
  input: string | URL,
  init: RequestInit = {},
  options: RetryOptions = {},
): Promise<Response> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = options.baseDelayMs ?? 300;
  const maxDelayMs = options.maxDelayMs ?? 4_000;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const retryableStatuses = options.retryableStatuses ?? DEFAULT_RETRYABLE_STATUSES;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(input, {
        ...init,
        signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      });

      if (!retryableStatuses.has(response.status) || attempt === maxAttempts) {
        return response;
      }

      const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"), maxDelayMs);
      const delayMs =
        retryAfterMs ?? computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs, random);
      await response.body?.cancel().catch(() => undefined);
      await sleep(delayMs);
    } catch (error) {
      lastError = error;
      const isTimeout = error instanceof Error && error.name === "TimeoutError";
      const isAbort = error instanceof Error && error.name === "AbortError";
      if (isTimeout || isAbort || attempt === maxAttempts) {
        throw error;
      }
      const delayMs = computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs, random);
      await sleep(delayMs);
    }
  }

  throw lastError;
}

/**
 * Runs an async worker over a list with bounded concurrency while preserving input order.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

type CacheEntry<V> = {
  value: V;
  expiresAt: number;
};

/**
 * Lightweight bounded in-memory TTL cache to conserve official API quota during live sessions.
 */
export class TtlCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();

  constructor(
    private readonly defaultTtlMs: number,
    private readonly maxEntries = 200,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: K, value: V, ttlMs = this.defaultTtlMs): void {
    const current = this.now();
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      for (const [entryKey, entry] of this.store) {
        if (entry.expiresAt <= current) this.store.delete(entryKey);
      }
      if (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey !== undefined) this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: current + ttlMs });
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}
