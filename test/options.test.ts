import { describe, expect, it, vi } from 'vitest';
import type { SearchOption } from 'dmhy-get-api-unofficial';
import { withSearchOptions } from '../server/options.ts';
import { fixtureClient } from './fixture.ts';

describe('official search-options snapshot', () => {
  it('preserves current counts, order, labels and decoded entities', async () => {
    const client = fixtureClient();
    try {
      const result = await client.getOptions();
      expect(result.meta).toEqual({
        source: 'static',
        snapshot: 'dmhy-2026-11-29',
      });
      expect(result.data.categories).toHaveLength(20);
      expect(result.data.groups).toHaveLength(97);
      expect(result.data.orders).toEqual([
        { value: 'date-desc', label: '發佈時間從後往前' },
        { value: 'date-asc', label: '發佈時間從前往後' },
        { value: 'rel', label: '相關度' },
      ]);
      expect(result.data.groups.slice(0, 4)).toEqual([
        { value: '0', label: '全部' },
        { value: '117', label: '動漫花園' },
        { value: '823', label: '拨雪寻春' },
        { value: '801', label: 'NC-Raws' },
      ]);
      expect(result.data.groups.at(-1)).toEqual({
        value: '883',
        label: '六四位元字幕組',
      });
      expect(result.data.groups).toContainEqual({
        value: '884',
        label: '高木同学',
      });
      expect(result.data.groups).toContainEqual({
        value: '877',
        label: '樱桃花字幕组&sakura-hana',
      });
      for (const entries of Object.values(result.data)) {
        expect(
          new Set(entries.map((entry: SearchOption) => entry.value)).size,
        ).toBe(entries.length);
      }
      result.data.groups[0].label = 'mutated';
      expect((await client.getOptions()).data.groups[0].label).toBe('全部');
    } finally {
      await client.close();
    }
  });
  it('delegates list calls, cancellation and shutdown without using legacy options', async () => {
    const original = fixtureClient();
    const getList = vi.spyOn(original, 'getList');
    const getTopic = vi.spyOn(original, 'getTopic');
    const legacyOptions = vi.spyOn(original, 'getOptions');
    const close = vi.spyOn(original, 'close');
    const client = withSearchOptions(original);
    const query = { team_id: '999999' };
    const call = { signal: new AbortController().signal };
    try {
      await client.getOptions();
      expect(legacyOptions).not.toHaveBeenCalled();
      await client.getList(query, call);
      expect(getList).toHaveBeenCalledWith(query, call);
      await client.getTopic('123_full_slug', call);
      expect(getTopic).toHaveBeenCalledWith('123_full_slug', call);
    } finally {
      await client.close();
    }
    expect(close).toHaveBeenCalledTimes(1);
  });
});
