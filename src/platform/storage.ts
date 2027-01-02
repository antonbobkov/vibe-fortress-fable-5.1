/**
 * Persistent storage.
 *
 * Implements `01-architecture/persistence.md` § Storage: IndexedDB with the three object stores
 * `saves`, `legends` and `settings`, plus the in-memory adapter the tests and the headless runner
 * use. Nothing above `platform` knows which of the two it is talking to.
 */

import { isChromium, isSafari } from './browser';

export type StoreName = 'saves' | 'legends' | 'settings';

/** The three object stores of `persistence.md` § Storage, in the order the database creates them. */
export const STORE_NAMES: readonly StoreName[] = Object.freeze(['saves', 'legends', 'settings']);

export interface StoredRecord<T> {
  readonly key: string;
  readonly value: T;
}

export interface StorageAdapter {
  readonly kind: 'indexeddb' | 'memory';
  put(store: StoreName, key: string, value: unknown): Promise<void>;
  /**
   * Put `value` under `key`, or delete what is there where `value` is undefined, unless `stays` says of what is there that
   * it stays. Looked at and done in one step: no other tab writes between the two. False when it stayed.
   */
  replace(store: StoreName, key: string, value: unknown, stays: (held: unknown) => boolean): Promise<boolean>;
  /** Put what `change` makes of what is under `key`, in one step as {@link replace}; nothing where there is none, or it makes none. */
  amend<T>(store: StoreName, key: string, change: (held: T) => T | undefined): Promise<void>;
  get<T>(store: StoreName, key: string): Promise<T | undefined>;
  /** Keys of a store, ascending, so listings never depend on insertion order. */
  keys(store: StoreName): Promise<string[]>;
  all<T>(store: StoreName): Promise<StoredRecord<T>[]>;
  delete(store: StoreName, key: string): Promise<void>;
  clear(store: StoreName): Promise<void>;
  close(): void;
}

/** `persistence.md` § Failure handling: the app keeps running and offers export. */
export class StorageQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

/** The adapter the tests, the headless runner and any platform without IndexedDB use. */
export class MemoryStorage implements StorageAdapter {
  readonly kind = 'memory';
  private readonly stores = new Map<StoreName, Map<string, unknown>>();

  constructor() {
    for (let k = 0; k < STORE_NAMES.length; k += 1) {
      this.stores.set(STORE_NAMES[k] as StoreName, new Map<string, unknown>());
    }
  }

  private storeOf(store: StoreName): Map<string, unknown> {
    const found = this.stores.get(store);
    if (found === undefined) throw new RangeError(`no object store named ${store}`);
    return found;
  }

  put(store: StoreName, key: string, value: unknown): Promise<void> {
    this.storeOf(store).set(key, value);
    return Promise.resolve();
  }

  replace(store: StoreName, key: string, value: unknown, stays: (held: unknown) => boolean): Promise<boolean> {
    const rows = this.storeOf(store);
    if (rows.has(key) && stays(rows.get(key))) return Promise.resolve(false);
    return (value === undefined ? this.delete(store, key) : this.put(store, key, value)).then(() => true);
  }

  async amend<T>(store: StoreName, key: string, change: (held: T) => T | undefined): Promise<void> {
    const held = this.storeOf(store).get(key) as T | undefined;
    const next = held === undefined ? undefined : change(held);
    if (next !== undefined) await this.put(store, key, next);
  }

  get<T>(store: StoreName, key: string): Promise<T | undefined> {
    return Promise.resolve(this.storeOf(store).get(key) as T | undefined);
  }

  keys(store: StoreName): Promise<string[]> {
    return Promise.resolve(Array.from(this.storeOf(store).keys()).sort());
  }

  async all<T>(store: StoreName): Promise<StoredRecord<T>[]> {
    const keys = await this.keys(store);
    const map = this.storeOf(store);
    return keys.map((key) => ({ key, value: map.get(key) as T }));
  }

  delete(store: StoreName, key: string): Promise<void> {
    this.storeOf(store).delete(key);
    return Promise.resolve();
  }

  clear(store: StoreName): Promise<void> {
    this.storeOf(store).clear();
    return Promise.resolve();
  }

  close(): void {
    // Nothing to release.
  }
}

/** The error to give for a request or a transaction that failed. */
function failure(error: DOMException | null): Error {
  if (error !== null && error.name === 'QuotaExceededError') return new StorageQuotaError(error.message);
  return error ?? new Error('IndexedDB request failed');
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = (): void => resolve(request.result);
    request.onerror = (): void => reject(failure(request.error));
  });
}

/**
 * A transaction that writes is done once it is complete, not when its requests succeed: Chrome finds a full
 * disk only as it commits, after the put has succeeded, and undoes it.
 */
function written(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = (): void => resolve();
    tx.onabort = (): void => reject(failure(tx.error));
  });
}

/** The page's database; the thread that proves the saves opens it too. */
export const DATABASE = 'deepholm';

/** The real adapter. One database, version 1, with the three stores. */
export class IndexedDbStorage implements StorageAdapter {
  readonly kind = 'indexeddb';
  private readonly name: string;
  private db: IDBDatabase | null = null;
  private opening: Promise<IDBDatabase> | null = null;

  constructor(name = DATABASE) {
    this.name = name;
  }

  private open(): Promise<IDBDatabase> {
    if (this.db !== null) return Promise.resolve(this.db);
    if (this.opening !== null) return this.opening;
    this.opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1) as IDBOpenDBRequest;
      request.onupgradeneeded = (): void => {
        const db = request.result;
        for (let k = 0; k < STORE_NAMES.length; k += 1) {
          const store = STORE_NAMES[k] as StoreName;
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
        }
      };
      request.onsuccess = (): void => {
        const db = request.result;
        this.db = db;
        // The browser may shut it (its data cleared, its disk gone): the next save opens it again.
        db.onclose = (): void => {
          if (this.db === db) this.close();
        };
        resolve(db);
      };
      request.onerror = (): void => {
        this.opening = null;
        reject(request.error ?? new Error('IndexedDB open failed'));
      };
    });
    return this.opening;
  }

  private async transaction(store: StoreName, mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const db = await this.open();
    return db.transaction(store, mode).objectStore(store);
  }

  private async write(store: StoreName, ask: (objectStore: IDBObjectStore) => IDBRequest): Promise<void> {
    const objectStore = await this.transaction(store, 'readwrite');
    const done = written(objectStore.transaction);
    ask(objectStore);
    await done;
  }

  async put(store: StoreName, key: string, value: unknown): Promise<void> {
    await this.write(store, (objectStore) => objectStore.put(value, key));
  }

  async replace(store: StoreName, key: string, value: unknown, stays: (held: unknown) => boolean): Promise<boolean> {
    let stayed = false;
    await this.write(store, (objectStore) => {
      const held = objectStore.get(key) as IDBRequest<unknown>;
      held.onsuccess = (): void => {
        stayed = held.result !== undefined && stays(held.result);
        if (stayed) return;
        if (value === undefined) objectStore.delete(key);
        else objectStore.put(value, key);
      };
      return held;
    });
    return !stayed;
  }

  async amend<T>(store: StoreName, key: string, change: (held: T) => T | undefined): Promise<void> {
    await this.write(store, (objectStore) => {
      const held = objectStore.get(key) as IDBRequest<T | undefined>;
      held.onsuccess = (): void => {
        const next = held.result === undefined ? undefined : change(held.result);
        if (next !== undefined) objectStore.put(next, key);
      };
      return held;
    });
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    const objectStore = await this.transaction(store, 'readonly');
    return (await wrap(objectStore.get(key))) as T | undefined;
  }

  async keys(store: StoreName): Promise<string[]> {
    const objectStore = await this.transaction(store, 'readonly');
    const keys = await wrap(objectStore.getAllKeys());
    return keys.map((k) => String(k)).sort();
  }

  async all<T>(store: StoreName): Promise<StoredRecord<T>[]> {
    const objectStore = await this.transaction(store, 'readonly');
    const keys = (await wrap(objectStore.getAllKeys())).map((k) => String(k));
    const values = (await wrap(objectStore.getAll())) as T[];
    const rows = keys.map((key, i) => ({ key, value: values[i] as T }));
    rows.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return rows;
  }

  async delete(store: StoreName, key: string): Promise<void> {
    await this.write(store, (objectStore) => objectStore.delete(key));
  }

  async clear(store: StoreName): Promise<void> {
    await this.write(store, (objectStore) => objectStore.clear());
  }

  close(): void {
    this.db?.close();
    this.db = null;
    this.opening = null;
  }
}

/** IndexedDB where the platform has it, the in-memory adapter where it does not. */
export function createStorage(name = DATABASE): StorageAdapter {
  const holder = globalThis as unknown as Record<string, unknown>;
  if (typeof holder['indexedDB'] === 'object' && holder['indexedDB'] !== null) {
    return new IndexedDbStorage(name);
  }
  return new MemoryStorage();
}

/** What a browser says of how long it keeps a page's store. */
export interface StoreBrowser {
  /** It answers `persist` by itself. Firefox asks the player, in words the game has no part in. */
  readonly silent: boolean;
  /** It deletes the store of a page that the player has not touched in a week, unless it keeps it for good. */
  readonly forgets: boolean;
  /** `navigator.storage`; absent where there is none. */
  readonly storage?: { persisted(): Promise<boolean>; persist(): Promise<boolean> };
}

const storeBrowser = (): StoreBrowser => ({
  silent: isChromium() || isSafari(),
  forgets: isSafari(),
  ...(typeof navigator === 'undefined' || navigator.storage?.persist === undefined ? {} : { storage: navigator.storage }),
});

/** `persistence.md` § How long a browser keeps the saves: asks the browser to keep them, and says whether it may delete them. */
export class StoreKeeper {
  private asked = false;

  constructor(private readonly browser: StoreBrowser = storeBrowser()) {}

  /** A save has been written: after the first of a visit the browser is asked to keep the store, if it has not promised it. */
  async saved(): Promise<void> {
    const { silent, storage } = this.browser;
    if (this.asked || !silent || storage === undefined) return;
    this.asked = true;
    if (!(await this.kept())) await storage.persist().catch(() => false);
  }

  /** Whether the browser deletes the saves after a week without playing. */
  async mayForget(): Promise<boolean> {
    return this.browser.forgets && !(await this.kept());
  }

  private async kept(): Promise<boolean> {
    return (await this.browser.storage?.persisted().catch(() => false)) ?? false;
  }
}
