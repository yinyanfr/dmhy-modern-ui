import { describe, expect, it } from 'vitest';
import {
  createListHistory,
  emptyListState,
  listHistoryKey,
  listHistoryStorageKey,
} from '../app/lib/list-history';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe('per-entry list UI state', () => {
  it('keeps snapshots stable and isolates history entries and result versions', () => {
    const store = createListHistory();
    expect(store.read('a', 'first')).toBe(emptyListState);
    store.write('a', 'first', { sort: 'size-desc', selected: ['123_test'] });
    expect(store.read('a', 'first')).toBe(store.read('a', 'first'));
    expect(store.read('b', 'first')).toBe(emptyListState);
    expect(store.read('a', 'new-results')).toBe(emptyListState);
    expect(store.read('a', 'first')).toMatchObject({ selected: ['123_test'] });
  });
  it('restores after document reload without persisting resource or query data', () => {
    const storage = memoryStorage();
    const key = listHistoryKey('default', 'private-search');
    const state = { sort: 'time-asc', selected: ['123_test'] } as const;
    createListHistory(storage).write(key, 'stamp', {
      ...state,
      selected: [...state.selected],
    });
    expect(createListHistory(storage).read(key, 'stamp')).toMatchObject(state);
    expect(storage.getItem(listHistoryStorageKey)).not.toContain(
      'private-search',
    );
    expect(key).not.toBe(listHistoryKey('default', 'another-search'));
    expect(key).not.toBe(listHistoryKey('new-entry', 'private-search'));
  });
  it('bounds retained entries and serialized storage', () => {
    const storage = memoryStorage();
    const store = createListHistory(storage);
    for (let index = 0; index < 25; index++) {
      store.write(String(index), 'stamp', { sort: 'upstream', selected: [] });
    }
    expect(store.read('0', 'stamp')).toBe(emptyListState);
    expect(JSON.parse(storage.getItem(listHistoryStorageKey)!)).toHaveLength(
      20,
    );
    for (let index = 0; index < 20; index++) {
      store.write(`large${index}`, 'stamp', {
        sort: 'upstream',
        selected: Array.from(
          { length: 100 },
          (_, id) => `${id}_${'a'.repeat(512)}`,
        ),
      });
    }
    expect(storage.getItem(listHistoryStorageKey)!.length).toBeLessThanOrEqual(
      200_000,
    );
  });
  it('tolerates disabled storage and corrupt or invalid saved data', () => {
    const store = createListHistory({
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    store.write('a', 'stamp', { sort: 'size-desc', selected: ['123_test'] });
    expect(store.read('a', 'stamp').selected).toEqual(['123_test']);
    for (const raw of [
      'not json',
      '{}',
      JSON.stringify([
        ['a', { fetchedAt: 'stamp', sort: 'invalid', selected: [] }],
      ]),
    ]) {
      expect(
        createListHistory({ getItem: () => raw, setItem: () => {} }).read(
          'a',
          'stamp',
        ),
      ).toBe(emptyListState);
    }
  });
});
