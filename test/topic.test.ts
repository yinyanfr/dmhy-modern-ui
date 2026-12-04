import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createDMHYClient, DMHYError } from 'dmhy-get-api-unofficial';
import { fixtureClient } from './fixture.ts';
import { createHost, errorHandler } from '../server/app.ts';
import { createLoadContext } from '../app/context.ts';
import { loader } from '../app/routes/topic.tsx';
import type { Route } from '../app/routes/+types/topic';
import { publicError } from '../server/errors.ts';
import { withSearchOptions } from '../server/options.ts';

// Synthetic upstream HTML, consumed only through the published library.
function topicHTML(files: string) {
  return `<div class="topic-main">
    <div class="topic-title"><h3>缺名文件详情</h3></div>
    <div class="topic-nfo"><p>保留的简介</p></div>
    <div class="resource-detail">
      <a href="magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567">磁力</a>
      <p>会员专用 <a href="https://dl.dmhy.org/2026/12/03/0123456789abcdef0123456789abcdef01234567.torrent">下载</a></p>
      <div class="file_list">${files}</div>
    </div>
  </div>`;
}

describe('topic integration', () => {
  it('preserves the published missing-name contract through the shared facade, API and loader', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(
          topicHTML(
            '<ul><li><img alt="not-a-filename"><span class="bt_file_size">1 GB</span></li></ul>',
          ),
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        ),
    );
    const client = withSearchOptions(createDMHYClient({ fetch }));
    const host = createHost({ client });
    host.use(errorHandler);
    try {
      const api = await request(host)
        .get('/api/topic/125_missing_name')
        .expect(200);
      expect(api.body.data).toMatchObject({
        title: '缺名文件详情',
        filesUnavailableReason: 'missing-name',
        description: [
          {
            type: 'element',
            tag: 'paragraph',
            children: [{ type: 'text', text: '保留的简介' }],
          },
        ],
        magnet: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
        torrent: { access: 'members-only' },
      });
      expect(api.body.data).not.toHaveProperty('files');
      const result = await loader({
        params: { slug: '125_missing_name' },
        request: new Request('http://localhost/topics/125_missing_name'),
        url: new URL('http://localhost/topics/125_missing_name'),
        pattern: '/topics/:slug',
        context: createLoadContext({
          client,
          nonce: 'test',
          requestId: 'test',
        }),
      } as Route.LoaderArgs);
      expect(result.data.result.data).toEqual(api.body.data);
      expect(result.data.result.meta.cache).toBe('hit');
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      await client.close();
    }
  });

  it('does not hide unrelated malformed file structures as missing names', async () => {
    const client = withSearchOptions(
      createDMHYClient({
        fetch: async () =>
          new Response(topicHTML('<table><tr><td>unknown</td></tr></table>'), {
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          }),
      }),
    );
    const host = createHost({ client });
    host.use(errorHandler);
    try {
      const response = await request(host)
        .get('/api/topic/125_missing_name')
        .expect(502);
      expect(response.body.error.code).toBe('PARSE_ERROR');
    } finally {
      await client.close();
    }
  });

  it('shares the client between the topic API and page loader, including cancellation', async () => {
    const client = fixtureClient();
    const spy = vi.spyOn(client, 'getTopic');
    const list = vi.spyOn(client, 'getList');
    const host = createHost({ client });
    host.use(errorHandler);
    try {
      const api = await request(host)
        .get('/api/topic/123_Example%21')
        .expect(200);
      const controller = new AbortController();
      const req = new Request('http://localhost/topics/123_Example%21', {
        signal: controller.signal,
      });
      const args = {
        params: { slug: '123_Example!' },
        request: req,
        url: new URL(req.url),
        pattern: '/topics/:slug',
        context: createLoadContext({
          client,
          nonce: 'test',
          requestId: 'test',
        }),
      } as Route.LoaderArgs;
      const result = await loader(args);
      expect(result.data.result).toEqual(api.body);
      expect(result.data.result.data.id).toBe('123_Example%21');
      expect(spy).toHaveBeenLastCalledWith('123_Example!', {
        signal: req.signal,
      });
      expect(list).not.toHaveBeenCalled();
      controller.abort();
      await expect(loader(args)).rejects.toMatchObject({
        init: { status: 499 },
      });
    } finally {
      await client.close();
    }
  });

  it('maps missing resources to 404 without exposing upstream messages', async () => {
    expect(
      publicError(new DMHYError('TOPIC_NOT_FOUND', 'private')),
    ).toMatchObject({
      status: 404,
      error: { code: 'TOPIC_NOT_FOUND', message: '资源不存在或已被删除。' },
    });
    const client = fixtureClient();
    const host = createHost({ client });
    host.use(errorHandler);
    try {
      const response = await request(host)
        .get('/api/topic/404_missing')
        .expect(404);
      expect(response.body.error.code).toBe('TOPIC_NOT_FOUND');
      expect(JSON.stringify(response.body)).not.toContain('private');
    } finally {
      await client.close();
    }
  });

  it('rate limits topic API, documents and data through the same host', async () => {
    const client = fixtureClient();
    const host = createHost({ client, rateMax: 2 });
    host.use((_req, res) => res.send('page'));
    host.use(errorHandler);
    try {
      await request(host).get('/topics/123_full_slug').expect(200);
      await request(host).get('/topics/123_full_slug.data').expect(200);
      await request(host).get('/api/topic/123_full_slug').expect(429);
    } finally {
      await client.close();
    }
  });
});
