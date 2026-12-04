// src/external/request-throttle.ts

/**
 * Simple in-process throttle: enforces a minimum gap between two
 * consecutive requests to the same provider. Keeps us within the
 * Nominatim usage policy (max 1 req/sec) without adding a dependency.
 */
export class RequestThrottle {
  private lastRequestAt = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly minIntervalMs: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    // Chain every call so concurrent callers are serialized.
    const result = this.queue.then(async () => {
      const now = Date.now();
      const wait = this.lastRequestAt + this.minIntervalMs - now;
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      this.lastRequestAt = Date.now();
      return task();
    });

    // Keep the queue alive even if the task rejects.
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );

    return result;
  }
}