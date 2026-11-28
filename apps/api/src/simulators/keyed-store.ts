/**
 * What a simulator has already done, by idempotency key (ADR-003 R2, ADR-005
 * R7). In this process's memory only, like the fault modes (A-26): a repeated
 * key returns the original result and creates nothing new.
 */
export class KeyedStore<T> {
  private readonly done = new Map<string, T>();

  /** The result stored for `key`, creating it with `create` the first time. */
  getOrCreate(key: string, create: () => T): T {
    const existing = this.done.get(key);
    if (existing !== undefined) return existing;
    const created = create();
    this.done.set(key, created);
    return created;
  }

  get(key: string): T | undefined {
    return this.done.get(key);
  }

  count(): number {
    return this.done.size;
  }
}
