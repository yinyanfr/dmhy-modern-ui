import request from 'supertest';
import express from 'express';
import type { RequestHandler } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { DMHYError } from 'dmhy-get-api-unofficial';
import { createHost, errorHandler, visitorKey } from '../server/app.ts';
import { fixtureClient } from './fixture.ts';
import { loader } from '../app/routes/home.tsx';
import type { Route } from '../app/routes/+types/home';
import { createServer } from 'node:http';
import { publicError } from '../server/errors.ts';
import { createLoadContext, hostContext } from '../app/context.ts';

describe('host and shared client', () => {
  it('keeps typed request contexts isolated while sharing the crawler', async () => {
    const client = fixtureClient();
    const first = createLoadContext({ client, nonce: 'first', requestId: '1' });
    const second = createLoadContext({
      client,
      nonce: 'second',
      requestId: '2',
    });
    expect(first.get(hostContext)).toEqual({
      client,
      nonce: 'first',
      requestId: '1',
    });
    expect(second.get(hostContext)).toEqual({
      client,
      nonce: 'second',
      requestId: '2',
    });
    expect(first.get(hostContext).client).toBe(second.get(hostContext).client);
    await client.close();
  });
  it('uses the same client for API and loader, with cancellation and no health fetch', async () => {
    const client = fixtureClient();
    const spy = vi.spyOn(client, 'getList');
    const host = createHost({ client });
    host.use(errorHandler);
    await request(host).get('/healthz').expect(200);
    expect(spy).not.toHaveBeenCalled();
    await request(host).get('/api/list?keyword=动画').expect(200);
    const controller = new AbortController();
    const loaded = await loader({
      request: new Request('http://localhost/?keyword=动画', {
        signal: controller.signal,
      }),
      context: createLoadContext({
        client,
        nonce: 'test',
        requestId: 'test',
      }),
      params: {},
      url: new URL('http://localhost/?keyword=动画'),
      pattern: '/',
    } as Route.LoaderArgs);
    const apiOptions = await request(host).get('/api/options').expect(200);
    expect(apiOptions.body).toEqual(loaded.data.options);
    expect(apiOptions.body.meta.snapshot).toBe('dmhy-2026-11-29');
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1][1]?.signal).toBeInstanceOf(AbortSignal);
    await client.close();
  });
  it('protects API, SSR and data with one bounded store; ignores spoofed proxies', async () => {
    const host = createHost({ client: fixtureClient(), rateMax: 2 });
    host.use((_req, res) => {
      res.send('page');
    });
    await request(host).get('/').set('X-Forwarded-For', '1.1.1.1').expect(200);
    await request(host)
      .get('/_.data')
      .set('X-Forwarded-For', '2.2.2.2')
      .expect(200);
    const res = await request(host)
      .get('/api/list')
      .set('X-Forwarded-For', '3.3.3.3')
      .expect(429);
    expect(res.headers['retry-after']).toBeDefined();
    await request(host).get('/healthz').expect(200);
  });
  it.each([false, true])(
    'limits static misses and raw dot-segment paths (development=%s)',
    async (development) => {
      const client = fixtureClient();
      const assets = express.Router();
      assets.use('/assets', express.static('public', { index: false }));
      assets.use(express.static('public', { index: false }));
      const host = createHost({ client, assets, development, rateMax: 1 });
      const page = vi.fn<RequestHandler>((_req, res) => {
        res.send('page');
      });
      host.use(page);
      host.use(errorHandler);
      try {
        // Actual files must not consume quota, even after it is exhausted.
        await request(host).get('/assets/favicon.ico').expect(200);
        await request(host).get('/favicon.ico').expect(200);
        await request(host).get('/').expect(200);
        await request(host).get('/').expect(429);
        // Supertest preserves these raw paths, unlike fetch's URL constructor.
        for (const path of [
          '/assets/../',
          '/assets/%2e%2e/',
          '/assets/../_.data',
          '/assets/%2e%2e/_.data',
          '/assets/missing.js',
          '/app/../',
          '/node_modules/../',
          '/@id/../',
        ]) {
          await request(host).get(path).expect(429);
        }
        await request(host).get('/assets/favicon.ico').expect(200);
        await request(host).get('/favicon.ico').expect(200);
        await request(host).get('/api/options').expect(429);
        await request(host).get('/healthz').expect(200);
        expect(page).toHaveBeenCalledTimes(1);
      } finally {
        await client.close();
      }
    },
  );
  it('counts a static miss once and protects API before asset middleware', async () => {
    const client = fixtureClient();
    const assets = vi.fn<RequestHandler>((_req, _res, next) => next());
    const host = createHost({ client, assets, rateMax: 2 });
    host.use((_req, res) => res.send('page'));
    try {
      await request(host).get('/assets/missing.js').expect(200);
      await request(host).get('/api/options').expect(200);
      expect(assets).toHaveBeenCalledTimes(1);
      await request(host).get('/_.data').expect(429);
    } finally {
      await client.close();
    }
  });
  it('fails closed at capacity and expires old visitor entries', async () => {
    let now = 0;
    const host = createHost({
      client: fixtureClient(),
      maxKeys: 1,
      trustProxy: ['loopback'],
      now: () => now,
    });
    await request(host)
      .get('/api/options')
      .set('X-Forwarded-For', '1.1.1.1')
      .expect(200);
    await request(host)
      .get('/api/options')
      .set('X-Forwarded-For', '2.2.2.2')
      .expect(503);
    now = 60_001;
    await request(host)
      .get('/api/options')
      .set('X-Forwarded-For', '2.2.2.2')
      .expect(200);
  });
  it('normalizes IPv4 mapped addresses and IPv6 /56', () => {
    expect(visitorKey('::ffff:127.0.0.1')).toBe(visitorKey('127.0.0.1'));
    expect(visitorKey('2001:db8:abcd:1201::1')).toBe(
      visitorKey('2001:db8:abcd:12ff::2'),
    );
  });
  it('returns safe typed errors, API 404/405 and no-store', async () => {
    const host = createHost({ client: fixtureClient() });
    host.use(errorHandler);
    const invalid = await request(host).get('/api/list?keyword=%').expect(400);
    expect(invalid.headers['cache-control']).toBe('no-store');
    const failure = await request(host)
      .get('/api/list?keyword=error')
      .expect(503);
    expect(failure.headers['retry-after']).toBe('5');
    expect(failure.text).not.toContain('private');
    await request(host).get('/api/missing').expect(404);
    await request(host).post('/api/list').expect(405);
    expect(failure.headers['content-security-policy']).toContain('nonce-');
  });
  it('passes loader failures safely without leaking upstream messages', async () => {
    const client = fixtureClient();
    vi.spyOn(client, 'getList').mockRejectedValue(
      new DMHYError('UPSTREAM_BLOCKED', 'secret html'),
    );
    try {
      await loader({
        request: new Request('http://localhost/'),
        context: createLoadContext({
          client,
          nonce: 'x',
          requestId: 'id',
        }),
        params: {},
        url: new URL('http://localhost/'),
        pattern: '/',
      } as Route.LoaderArgs);
      expect.unreachable();
    } catch (error) {
      expect(JSON.stringify(error)).not.toContain('secret html');
    }
  });
  it('aborts the library call when an API visitor disconnects', async () => {
    const client = fixtureClient();
    const entered = Promise.withResolvers<void>();
    const cancelled = Promise.withResolvers<void>();
    vi.spyOn(client, 'getList').mockImplementation(
      (_query, options) =>
        new Promise((_resolve, reject) => {
          options!.signal!.addEventListener(
            'abort',
            () => {
              cancelled.resolve();
              reject(new DMHYError('ABORTED', 'aborted'));
            },
            { once: true },
          );
          entered.resolve();
        }),
    );
    const app = createHost({ client });
    app.use(errorHandler);
    const server = createServer(app);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const port = (server.address() as { port: number }).port;
    const controller = new AbortController();
    const pending = fetch(`http://127.0.0.1:${port}/api/list`, {
      signal: controller.signal,
    }).catch(() => {});
    try {
      await entered.promise;
      controller.abort();
      await cancelled.promise;
      await pending;
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await client.close();
    }
  });
  it('sets explicit CORS only for allowlisted origins and never logs queries', async () => {
    const log = vi.fn();
    const app = createHost({
      client: fixtureClient(),
      logger: log,
      corsOrigins: ['https://allowed.example'],
    });
    const allowed = await request(app)
      .get('/api/list?keyword=secret-search')
      .set('Origin', 'https://allowed.example')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://allowed.example',
    );
    const denied = await request(app)
      .get('/api/options')
      .set('Origin', 'https://evil.example')
      .expect(200);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    await request(app)
      .options('/api/list')
      .set('Origin', 'https://allowed.example')
      .expect(204);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-search');
  });
  it.each([
    ['INVALID_QUERY', 400],
    ['NETWORK_ERROR', 502],
    ['UPSTREAM_TIMEOUT', 504],
    ['UPSTREAM_STATUS', 502],
    ['UPSTREAM_BLOCKED', 502],
    ['RESPONSE_TOO_LARGE', 502],
    ['PARSE_ERROR', 502],
    ['OVERLOADED', 503],
    ['COOLDOWN', 503],
    ['ABORTED', 499],
    ['CLOSED', 503],
  ] as const)('maps %s to %i without exposing details', (code, status) => {
    const result = publicError(new DMHYError(code, 'private-detail'));
    expect(result.status).toBe(status);
    expect(result.error.message).not.toContain('private-detail');
  });
  it('redacts unknown exceptions', () => {
    expect(publicError(new Error('secret'))).toMatchObject({
      status: 500,
      error: { code: 'INTERNAL_ERROR' },
    });
  });
});
