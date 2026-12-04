import type { LocalSort } from './display';

export interface ListHistoryState {
  sort: LocalSort;
  selected: string[];
}
interface Entry extends ListHistoryState {
  fetchedAt: string;
}
export const emptyListState: ListHistoryState = {
  sort: 'upstream',
  selected: [],
};
export const listHistoryStorageKey = 'dmhy:list-history:v1';
const maxEntries = 20;
const maxLength = 200_000;
const sorts: LocalSort[] = [
  'upstream',
  'size-desc',
  'size-asc',
  'time-desc',
  'time-asc',
];

// Initial document entries use Router's shared "default" key. Include a query
// fingerprint so separate full-page searches cannot inherit each other's state.
// This is a UI identity discriminator, not a security or anonymization boundary.
export function listHistoryKey(historyKey: string, query: string) {
  let hash = 14695981039346656037n;
  for (const char of query) {
    hash ^= BigInt(char.codePointAt(0)!);
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return `${historyKey}:${hash.toString(16)}`;
}

// UI state only: no query URLs, titles, magnets, or fetched resource data.
// The caller creates this store only in the browser, never in a server request.
export function createListHistory(
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
) {
  const entries = new Map<string, Entry>();
  try {
    const raw = storage?.getItem(listHistoryStorageKey);
    if (raw && raw.length <= maxLength) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const value of parsed.slice(-maxEntries)) {
          if (!Array.isArray(value) || value.length !== 2) continue;
          const [key, entry] = value;
          if (
            typeof key !== 'string' ||
            key.length > 100 ||
            !entry ||
            typeof entry.fetchedAt !== 'string' ||
            entry.fetchedAt.length > 100 ||
            !sorts.includes(entry.sort) ||
            !Array.isArray(entry.selected) ||
            entry.selected.length > 500 ||
            !entry.selected.every(
              (id: unknown) => typeof id === 'string' && id.length <= 2048,
            )
          )
            continue;
          entries.set(key, entry);
        }
      }
    }
  } catch {
    // Private browsing, denied storage, or corrupt data: keep working in memory.
  }
  return {
    read(key: string, fetchedAt: string): ListHistoryState {
      const entry = entries.get(key);
      return entry?.fetchedAt === fetchedAt ? entry : emptyListState;
    },
    write(key: string, fetchedAt: string, state: ListHistoryState) {
      entries.delete(key);
      entries.set(key, { ...state, fetchedAt });
      let serialized = JSON.stringify([...entries]);
      while (entries.size > maxEntries || serialized.length > maxLength) {
        entries.delete(entries.keys().next().value!);
        serialized = JSON.stringify([...entries]);
      }
      try {
        storage?.setItem(listHistoryStorageKey, serialized);
      } catch {
        // Memory still preserves same-document back/forward navigation.
      }
    },
  };
}
