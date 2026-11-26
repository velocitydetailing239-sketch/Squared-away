import { SCHEMA_VERSION, type AppData } from '../domain/types';
import { DataError, migrate } from './schema';

/**
 * The only thing the app knows about persistence. Swap `storage` for an adapter that
 * talks to a real backend (same three methods) and nothing else has to change.
 */
export interface StorageAdapter {
  load(): Promise<AppData | null>;
  save(data: AppData): Promise<void>;
  clear(): Promise<void>;
}

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const STORAGE_KEY = 'squared-away:data';

/** Some browsers/frames block localStorage and throw on access. Never let that crash the app. */
function browserStorage(): KV | undefined {
  try {
    const ls = globalThis.localStorage;
    ls.getItem(STORAGE_KEY);
    return ls;
  } catch {
    return undefined;
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  constructor(
    private readonly key: string = STORAGE_KEY,
    private readonly kv: KV | undefined = browserStorage(),
  ) {}

  async load(): Promise<AppData | null> {
    if (!this.kv) return null;
    const raw = this.kv.getItem(this.key);
    if (!raw) return null;
    try {
      return migrate(JSON.parse(raw));
    } catch (err) {
      // Never silently destroy data: park the unreadable copy so it can be recovered.
      this.kv.setItem(`${this.key}:corrupt:${Date.now()}`, raw);
      console.error('Stored data could not be read; a backup copy was kept.', err);
      return null;
    }
  }

  async save(data: AppData): Promise<void> {
    if (!this.kv) throw new Error('this browser is blocking local storage, so changes only last until you close the page');
    this.kv.setItem(this.key, JSON.stringify(envelope(data)));
  }

  async clear(): Promise<void> {
    this.kv?.removeItem(this.key);
  }
}

/** Wrapper written to storage and to export files. */
export function envelope(data: AppData) {
  return { app: 'squared-away', schemaVersion: SCHEMA_VERSION, savedAt: new Date().toISOString(), data };
}

export function exportJSON(data: AppData): string {
  return JSON.stringify(envelope(data), null, 2);
}

/** Parse and validate an exported file. Throws DataError with a readable message. */
export function parseImport(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new DataError("That file isn't valid JSON.");
  }
  return migrate(raw);
}

export const storage: StorageAdapter = new LocalStorageAdapter();
