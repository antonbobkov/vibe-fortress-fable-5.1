/**
 * The browser's save store on a full disk (`01-architecture/persistence.md` § Failure handling). A stand-in for IndexedDB does as
 * Chrome was seen to do with its quota used up: the put succeeds, and the transaction is undone as it commits.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { IndexedDbStorage, StorageQuotaError } from '@platform/storage';

const later = (run: () => void): void => { setTimeout(run, 0); };
type Heard = (() => void) | null | undefined;

/** A database of one table that holds so many letters, and what a page hears of it. */
class Disk {
  readonly rows = new Map<string, string>();
  opened = 0;
  broken = 0;
  db: { onclose?: Heard; shut: boolean } | null = null;
  constructor(readonly room: number) {}

  open(): unknown {
    this.opened += 1;
    const request: { result?: unknown; error?: unknown; onsuccess?: Heard; onerror?: Heard } = {};
    later(() => {
      if (this.broken > 0) {
        this.broken -= 1;
        request.error = new Error('no disk');
        request.onerror?.();
        return;
      }
      const db = { shut: false, onclose: null as Heard, close: (): void => { db.shut = true; }, transaction: (): unknown => {
        if (db.shut) throw new Error('InvalidStateError');
        return this.transaction();
      } };
      this.db = db;
      request.result = db;
      request.onsuccess?.();
    });
    return request;
  }

  private transaction(): unknown {
    const was = new Map(this.rows);
    const tx: { error: unknown; oncomplete?: Heard; onabort?: Heard; objectStore?: () => unknown } = { error: null };
    const ask = (run: () => unknown): unknown => {
      const request: { result?: unknown; onsuccess?: Heard } = {};
      later(() => {
        request.result = run();
        request.onsuccess?.();
        later(() => {
          if ([...this.rows.values()].reduce((n, v) => n + v.length, 0) <= this.room) { tx.oncomplete?.(); return; }
          this.rows.clear();
          was.forEach((v, k) => this.rows.set(k, v));
          tx.error = Object.assign(new Error(''), { name: 'QuotaExceededError' });
          tx.onabort?.();
        });
      });
      return request;
    };
    const store = {
      transaction: tx,
      put: (value: string, key: string) => ask(() => { this.rows.set(key, value); return key; }),
      get: (key: string) => ask(() => this.rows.get(key)),
      delete: (key: string) => ask(() => { this.rows.delete(key); }),
    };
    tx.objectStore = () => store;
    return tx;
  }
}

const holder = globalThis as { indexedDB?: unknown };
const had = holder.indexedDB;
afterEach(() => { holder.indexedDB = had; });

describe('the save store when the disk is full or gone', () => {
  it('says that a save did not fit, though its put succeeded, and the save before it is there still', async () => {
    holder.indexedDB = new Disk(10);
    const storage = new IndexedDbStorage();
    await storage.put('saves', 'a', 'small');
    await expect(storage.put('saves', 'a', 'a great deal larger')).rejects.toBeInstanceOf(StorageQuotaError);
    expect(await storage.get('saves', 'a')).toBe('small');
  });

  it('opens the store again after a time it could not, and after the browser has shut it', async () => {
    const disk = new Disk(100);
    holder.indexedDB = disk;
    disk.broken = 1;
    const storage = new IndexedDbStorage();
    await expect(storage.put('saves', 'a', 'one')).rejects.toThrow('no disk');
    await storage.put('saves', 'a', 'two');
    const { db } = disk;
    if (db === null) throw new Error('not open');
    db.shut = true;
    db.onclose?.();
    await storage.put('saves', 'a', 'three');
    expect(await storage.get('saves', 'a')).toBe('three');
    expect(disk.opened).toBe(3);
  });
});
