import { describe, expect, it } from 'vitest';
import { LocalStorageAdapter, exportJSON, parseImport } from './storage';
import { DataError } from './schema';
import { makeData, tx } from '../test/helpers';
import { createSampleData } from '../state/seed';

function memoryKV() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('storage adapter', () => {
  it('round-trips data', async () => {
    const kv = memoryKV();
    const store = new LocalStorageAdapter('k', kv);
    const data = makeData({ transactions: [tx('2026-03-02', 1234)] });
    await store.save(data);
    expect(await store.load()).toEqual(data);
  });

  it('returns null when empty', async () => {
    expect(await new LocalStorageAdapter('k', memoryKV()).load()).toBeNull();
  });

  it('keeps a backup instead of destroying unreadable data', async () => {
    const kv = memoryKV();
    kv.setItem('k', '{not json');
    expect(await new LocalStorageAdapter('k', kv).load()).toBeNull();
    expect([...kv.m.keys()].some((k) => k.startsWith('k:corrupt:'))).toBe(true);
  });
});

describe('export / import', () => {
  it('imports what it exports', () => {
    const data = makeData({ transactions: [tx('2026-03-02', 500)] });
    expect(parseImport(exportJSON(data))).toEqual(data);
  });

  it('rejects garbage with a readable message', () => {
    expect(() => parseImport('nope')).toThrow(DataError);
    expect(() => parseImport('{"transactions":[{"id":"x","kind":"expense","amount":1.5,"date":"2026-03-01"}]}')).toThrow(/whole cents/);
    expect(() => parseImport('{"schemaVersion":99}')).toThrow(/newer version/);
  });

  it('accepts the generated sample data', () => {
    const sample = createSampleData('2026-11-26');
    expect(parseImport(exportJSON(sample)).transactions.length).toBe(sample.transactions.length);
  });
});
