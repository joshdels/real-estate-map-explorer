import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PropertyStore } from '@/lib/store';
import type { DataRepository, Dataset } from '@/lib/types';

const seed: Dataset = { metadata: { name: 'test', version: 1, isSample: true, notice: 'sample' }, utilities: {}, destinations: [], routes: [], properties: [], providers: [], groups: [], reviews: [] };

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

describe('PropertyStore', () => {
  it('persists mutations through the configured repository', async () => {
    const repository: DataRepository = { source: 'local', load: vi.fn(async () => structuredClone(seed)), save: vi.fn(async () => undefined) };
    const store = new PropertyStore(repository); await store.initialize(); await store.saveUtilities({ Water: ['Municipal'] });
    expect(repository.save).toHaveBeenCalledOnce(); expect(store.snapshot().utilities.Water).toEqual(['Municipal']);
  });

  it('surfaces a load failure instead of silently using sample data', async () => {
    const repository: DataRepository = { source: 'django', load: vi.fn(async () => { throw new Error('offline'); }), save: vi.fn(async () => undefined) };
    const store = new PropertyStore(repository);
    await expect(store.initialize()).rejects.toThrow('offline');
  });

  it('surfaces a save failure instead of silently writing to local storage', async () => {
    const repository: DataRepository = { source: 'django', load: vi.fn(async () => structuredClone(seed)), save: vi.fn(async () => { throw new Error('write rejected'); }) };
    const store = new PropertyStore(repository); await store.initialize();
    await expect(store.saveUtilities({ Internet: ['Fiber'] })).rejects.toThrow('write rejected');
    expect(store.source).toBe('django');
  });
});
