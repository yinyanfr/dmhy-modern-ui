import {
  createDMHYClient,
  DMHYError,
  normalizeQuery,
} from 'dmhy-get-api-unofficial';
import type { DMHYClient, ListResult } from 'dmhy-get-api-unofficial';
import { withSearchOptions } from '../server/options.ts';

export function fixtureClient(): DMHYClient {
  const optionsClient = withSearchOptions(
    createDMHYClient({
      fetch: async () => {
        throw new Error('Network is forbidden in fixture mode');
      },
    }),
  );
  return {
    getOptions: () => optionsClient.getOptions(),
    close: () => optionsClient.close(),
    async getList(input, call) {
      if (call?.signal?.aborted) throw new DMHYError('ABORTED', 'cancelled');
      const query = normalizeQuery(input);
      if (query.keyword === 'error')
        throw new DMHYError('COOLDOWN', 'private upstream failure', 5000);
      const stamp = '2026-11-29T02:00:00.000Z';
      const result: ListResult = {
        data:
          query.keyword === 'empty'
            ? []
            : [
                {
                  id: '123_full_slug',
                  title: `${query.keyword || '示例动画'} · 第 ${query.page} 页`,
                  time: stamp,
                  size: 0,
                  seeder: 0,
                  completed: 0,
                  category: '动画',
                  categoryId: '2',
                  group: '测试字幕组',
                  groupId: '999999',
                  uploader: '测试发布者',
                  uploaderId: '888888',
                  magnet:
                    'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
                },
                { id: '124_unknown', title: '未知字段与无磁力', size: 1024 },
              ],
        meta: {
          fetchedAt: stamp,
          expiresAt: '2026-11-29T02:10:00.000Z',
          staleUntil: '2026-11-29T03:00:00.000Z',
          cache: query.keyword === 'stale' ? 'stale' : 'hit',
          stale: query.keyword === 'stale',
        },
      };
      return result;
    },
  };
}
