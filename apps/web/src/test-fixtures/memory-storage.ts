import type { StorageLike } from "../features/connection/preferences.ts";

/** In-memory StorageLike for tests (T-0630: was duplicated per file). */
export class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();

  clear(): void {
    this.values.clear();
  }

  get length(): number {
    return this.values.size;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}
