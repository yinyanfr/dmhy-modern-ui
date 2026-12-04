import { useCallback, useSyncExternalStore } from 'react';
import { createListHistory, emptyListState } from './list-history';
import type { ListHistoryState } from './list-history';

let browserHistory: ReturnType<typeof createListHistory> | undefined;
const listeners = new Set<() => void>();
function history() {
  if (!browserHistory) {
    let storage: Storage | undefined;
    try {
      storage = window.sessionStorage;
    } catch {
      // Use an in-memory fallback when storage is disabled.
    }
    browserHistory = createListHistory(storage);
  }
  return browserHistory;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const serverSnapshot = () => emptyListState;

export function useListHistory(key: string, fetchedAt: string) {
  const snapshot = useCallback(
    () => history().read(key, fetchedAt),
    [key, fetchedAt],
  );
  const state = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const update = useCallback(
    (change: (previous: ListHistoryState) => ListHistoryState) => {
      const store = history();
      store.write(key, fetchedAt, change(store.read(key, fetchedAt)));
      for (const listener of listeners) listener();
    },
    [key, fetchedAt],
  );
  return [state, update] as const;
}
