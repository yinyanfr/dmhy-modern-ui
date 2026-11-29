import type { DMHYItem, NormalizedQuery } from 'dmhy-get-api-unofficial';

export function bytes(value?: number) {
  if (value === undefined || !Number.isFinite(value) || value < 0) return '—';
  if (value === 0) return '0 B';
  const unit = Math.min(4, Math.floor(Math.log(value) / Math.log(1024)));
  return `${(value / 1024 ** unit).toFixed(unit ? 2 : 0)} ${['B', 'KiB', 'MiB', 'GiB', 'TiB'][unit]}`;
}
export function date(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}
export function safeMagnet(value?: string) {
  return value && /^magnet:\?xt=urn:btih:[a-zA-Z0-9]+(?:&|$)/.test(value)
    ? value
    : undefined;
}
export function queryHref(
  query: NormalizedQuery,
  updates: Record<string, string | number> = {},
) {
  const next = { ...query, ...updates };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (
      value === '' ||
      (['sort_id', 'team_id', 'user_id'].includes(key) && value === '0') ||
      (key === 'page' && value === 1) ||
      (key === 'order' && value === 'date-desc')
    )
      continue;
    params.set(key, String(value));
  }
  return `/?${params}`;
}
export type LocalSort =
  'upstream' | 'size-desc' | 'size-asc' | 'time-desc' | 'time-asc';
export function sortedItems(items: DMHYItem[], sort: LocalSort) {
  if (sort === 'upstream') return items;
  const [key, direction] = sort.split('-');
  const value = (item: DMHYItem) =>
    key === 'size' ? item.size : item.time ? Date.parse(item.time) : undefined;
  return [...items].sort((a, b) => {
    const av = value(a),
      bv = value(b);
    if (
      (av === undefined || !Number.isFinite(av)) &&
      (bv === undefined || !Number.isFinite(bv))
    )
      return 0;
    if (av === undefined || !Number.isFinite(av)) return 1;
    if (bv === undefined || !Number.isFinite(bv)) return -1;
    return (av - bv) * (direction === 'asc' ? 1 : -1);
  });
}
