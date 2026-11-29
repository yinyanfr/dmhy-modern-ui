import { describe, expect, it } from 'vitest';
import { parseQuery } from '../server/query.ts';
import {
  bytes,
  date,
  queryHref,
  safeMagnet,
  sortedItems,
} from '../app/lib/display.ts';

describe('query boundary', () => {
  it('decodes once and preserves Chinese, percent and plus', () => {
    expect(parseQuery('/?keyword=%E5%8A%A8%E7%94%BB%25%2B+').keyword).toBe(
      '动画%+',
    );
  });
  it.each([
    '/?keyword=%',
    '/?keyword=%FF',
    '/?keyword=a&keyword=b',
    '/?page=0',
    '/?page=1001',
    '/?order=',
    '/?page[]=1',
    '/?unknown=1',
    '/?keyword=' + '番'.repeat(201),
    '/?keyword=%00',
    '/?sort_id=-1',
  ])('rejects %s', (url) => {
    expect(() => parseQuery(url)).toThrow();
  });
  it('allows unknown snapshot IDs and clears conditions', () => {
    const query = parseQuery('/?team_id=999999&page=8');
    expect(
      parseQuery(queryHref(query, { team_id: '0', page: 1 })).team_id,
    ).toBe('0');
  });
  it('recognizes framework routing only on data requests', () => {
    expect(parseQuery('/_root.data?_routes=routes%2Fhome').page).toBe(1);
    expect(() => parseQuery('/?_routes=x')).toThrow();
  });
});
describe('display', () => {
  it('keeps zero distinct from unknown', () => {
    expect(bytes(0)).toBe('0 B');
    expect(bytes()).toBe('—');
    expect(bytes(1024)).toBe('1.00 KiB');
    expect(date('2026-11-29T00:00:00Z')).toContain('08:00');
  });
  it('does not mutate upstream order and puts missing values last', () => {
    const items = [
      { id: 'a', title: 'a' },
      { id: 'b', title: 'b', size: 0 },
      { id: 'c', title: 'c', size: 1024 },
    ];
    expect(sortedItems(items, 'size-desc').map((i) => i.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
    expect(items[0].id).toBe('a');
  });
  it('rejects executable and malformed magnet links', () => {
    expect(safeMagnet('javascript:alert(1)')).toBeUndefined();
    expect(safeMagnet('magnet:?xt=urn:btih:abc')).toBeTruthy();
  });
});
