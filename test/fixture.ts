import {
  createDMHYClient,
  DMHYError,
  normalizeQuery,
  normalizeTopicSlug,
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
    async getTopic(input, call) {
      if (call?.signal?.aborted) throw new DMHYError('ABORTED', 'cancelled');
      const id = normalizeTopicSlug(input);
      if (id === '404_missing')
        throw new DMHYError('TOPIC_NOT_FOUND', 'private');
      if (id === '503_error') throw new DMHYError('COOLDOWN', 'private', 5000);
      const stamp = '2026-11-29T02:00:00.000Z';
      return {
        data: {
          id,
          title: '示例种子详情',
          url: `https://share.dmhy.org/topics/view/${id}.html`,
          time: stamp,
          size: 0,
          category: '动画',
          group: '测试字幕组',
          uploader: '测试发布者',
          magnet:
            'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
          infoHash: '0123456789abcdef0123456789abcdef01234567',
          imagePolicy: 'unsupported',
          torrent: {
            url: 'https://dl.dmhy.org/2026/12/03/0123456789abcdef0123456789abcdef01234567.torrent',
            access: 'members-only',
          },
          description: [
            {
              type: 'element',
              tag: 'container',
              children: [
                {
                  type: 'element',
                  tag: 'paragraph',
                  children: [
                    { type: 'text', text: '<script>alert("test")</script>' },
                    { type: 'image', alt: '封面', status: 'unsupported' },
                  ],
                },
              ],
            },
          ],
          files:
            id === '124_unknown' || id === '125_missing_name'
              ? undefined
              : id === '126_empty_files'
                ? []
                : [
                    { name: '示例.mp4', path: '目录/示例.mp4', size: 0 },
                    { name: '字幕.ass', path: '目录/字幕.ass' },
                  ],
          filesUnavailableReason:
            id === '125_missing_name' ? 'missing-name' : undefined,
        },
        meta: {
          fetchedAt: stamp,
          expiresAt: '2026-11-29T02:10:00.000Z',
          staleUntil: '2026-11-29T03:00:00.000Z',
          cache: 'hit',
          stale: id === '123_stale',
        },
      };
    },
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
      if (query.keyword === 'history') {
        for (let index = 0; index < 40; index++) {
          result.data.push({
            id: `${1000 + index}_history`,
            title: `历史资源 ${index} · 第 ${query.page} 页`,
            size: (index + 2) * 1024,
            magnet:
              'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
          });
        }
      }
      return result;
    },
  };
}
