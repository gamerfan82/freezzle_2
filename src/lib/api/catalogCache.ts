/**
 * Minimal in-memory cache for the public catalog endpoints.
 *
 * - caches successful responses only; a rejection deletes the in-flight entry
 *   and leaves nothing behind;
 * - concurrent calls for the same key share one request;
 * - `invalidate` / `invalidateAll` bump a per-key epoch, so a response that
 *   arrives after an invalidation is returned to its caller but never cached.
 *
 * Deliberately not a data-fetching framework: no persistence, no timers, no
 * localStorage, no dependencies.
 */

export type CatalogLoader<K, V> = (key: K) => Promise<V>;

export class CatalogCache<K, V> {
  private readonly values = new Map<K, V>();
  private readonly inflight = new Map<K, Promise<V>>();
  private readonly epochs = new Map<K, number>();

  constructor(private readonly loader: CatalogLoader<K, V>) {}

  async get(key: K): Promise<V> {
    const cached = this.values.get(key);
    if (cached !== undefined) return cached;

    const pending = this.inflight.get(key);
    if (pending) return pending;

    const epoch = this.epochs.get(key) ?? 0;
    let request: Promise<V>;
    request = this.loader(key).then(
      (value) => {
        if ((this.epochs.get(key) ?? 0) === epoch) this.values.set(key, value);
        if (this.inflight.get(key) === request) this.inflight.delete(key);
        return value;
      },
      (error: unknown) => {
        if (this.inflight.get(key) === request) this.inflight.delete(key);
        throw error;
      },
    );

    this.inflight.set(key, request);
    return request;
  }

  has(key: K): boolean {
    return this.values.has(key);
  }

  peek(key: K): V | undefined {
    return this.values.get(key);
  }

  /** Drops one key; the next call performs a fresh request. */
  invalidate(key: K): void {
    this.epochs.set(key, (this.epochs.get(key) ?? 0) + 1);
    this.values.delete(key);
    this.inflight.delete(key);
  }

  /** Drops every key this cache knows about (cached or in flight). */
  invalidateAll(): void {
    const keys = new Set<K>([
      ...this.epochs.keys(),
      ...this.values.keys(),
      ...this.inflight.keys(),
    ]);

    for (const key of keys) {
      this.epochs.set(key, (this.epochs.get(key) ?? 0) + 1);
    }

    this.values.clear();
    this.inflight.clear();
  }
}
