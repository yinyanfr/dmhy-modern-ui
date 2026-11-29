import { randomBytes, randomUUID } from 'node:crypto';
import express from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import helmet from 'helmet';
import ipaddr from 'ipaddr.js';
import { createDMHYRouter } from 'dmhy-get-api-unofficial/http';
import type { DMHYClient } from 'dmhy-get-api-unofficial';
import { publicError } from './errors.ts';

export type HostOptions = {
  client: DMHYClient;
  trustProxy?: string[];
  corsOrigins?: string[];
  rateMax?: number;
  maxKeys?: number;
  now?: () => number;
  development?: boolean;
  assets?: RequestHandler;
  logger?: (event: Record<string, unknown>) => void;
};

export function visitorKey(ip: string) {
  const address = ipaddr.process(ip);
  if (address.kind() === 'ipv4') return address.toString();
  // Aggregate IPv6 privacy addresses to a /56, not one bucket per address.
  const bytes = address.toByteArray();
  return bytes
    .slice(0, 7)
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}

export function createHost(options: HostOptions) {
  const app = express();
  const now = options.now ?? Date.now;
  const max = options.rateMax ?? 60;
  const maxKeys = options.maxKeys ?? 10_000;
  if (![max, maxKeys].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new Error('Invalid rate limits');
  const visitors = new Map<string, { until: number; count: number }>();
  app.disable('x-powered-by');
  app.set('query parser', false);
  app.set(
    'trust proxy',
    options.trustProxy?.length ? options.trustProxy : false,
  );
  app.use((req, res, next) => {
    res.locals.nonce = randomBytes(18).toString('base64');
    res.locals.requestId = randomUUID();
    res.set({
      'X-Request-Id': res.locals.requestId,
      'Cache-Control': 'no-store',
    });
    const start = now();
    res.on('finish', () =>
      options.logger?.({
        event: 'request',
        requestId: res.locals.requestId,
        method: req.method,
        route: [
          '/api/list',
          '/api/options',
          '/healthz',
          '/',
          '/_root.data',
          '/.data',
        ].includes(req.path)
          ? req.path
          : 'other',
        status: res.statusCode,
        durationMs: now() - start,
      }),
    );
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: options.development
        ? false
        : {
            directives: {
              'script-src': [
                "'self'",
                (_req, res) =>
                  `'nonce-${(res as express.Response).locals.nonce}'`,
              ],
              'style-src': ["'self'", "'unsafe-inline'"],
              'img-src': ["'self'", 'data:'],
              'connect-src': ["'self'"],
              'object-src': ["'none'"],
              'base-uri': ["'self'"],
              'frame-ancestors': ["'none'"],
              'upgrade-insecure-requests': null,
            },
          },
      // Terminating HTTPS is the reverse proxy's responsibility.
      strictTransportSecurity: false,
    }),
  );
  app.use((req, res, next) => {
    if (req.originalUrl.length > 8192) {
      res.status(414).send('请求地址过长');
      return;
    }
    if (req.path.startsWith('/api/')) {
      const origin = req.get('Origin');
      if (origin && options.corsOrigins?.includes(origin)) {
        res.set('Access-Control-Allow-Origin', origin).vary('Origin');
        res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      }
    }
    next();
  });
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });
  const limiter: RequestHandler = (req, res, next) => {
    // Every business request counts, including static misses that fall through
    // to React Router (which may normalize dot segments in the request path).
    const time = now();
    const key = visitorKey(req.ip ?? req.socket.remoteAddress ?? '127.0.0.1');
    let entry = visitors.get(key);
    if (entry && entry.until <= time) {
      visitors.delete(key);
      entry = undefined;
    }
    if (!entry) {
      if (visitors.size >= maxKeys)
        for (const [key, value] of visitors)
          if (value.until <= time) visitors.delete(key);
      if (visitors.size >= maxKeys) {
        res
          .set('Retry-After', '60')
          .status(503)
          .json({ error: { code: 'OVERLOADED', message: '服务繁忙' } });
        return;
      }
      entry = { until: time + 60_000, count: 0 };
      visitors.set(key, entry);
    }
    if (++entry.count > max) {
      res
        .set(
          'Retry-After',
          String(Math.max(1, Math.ceil((entry.until - time) / 1000))),
        )
        .status(429)
        .json({
          error: { code: 'RATE_LIMITED', message: '请求过于频繁，请稍后重试' },
          requestId: res.locals.requestId,
        });
      return;
    }
    next();
  };
  app.use('/api', limiter);
  app.use('/api', (req, res, next) => {
    if (
      req.method === 'OPTIONS' &&
      res.hasHeader('Access-Control-Allow-Origin')
    ) {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use('/api', createDMHYRouter(options.client));
  app.use('/api', (_req, res) => {
    res
      .status(404)
      .json({ error: { code: 'NOT_FOUND', message: '接口不存在' } });
  });
  // Only requests actually handled by static/Vite middleware bypass the
  // business quota. Never infer that a request is an asset from its URL.
  if (options.assets) app.use(options.assets);
  app.use(limiter);
  return app;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const result = publicError(error);
  if (result.retryAfter) res.set('Retry-After', result.retryAfter);
  res
    .status(result.status)
    .json({ error: result.error, requestId: res.locals.requestId });
};
