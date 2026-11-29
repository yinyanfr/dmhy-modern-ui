// Deliberately separate from server.ts and excluded from the runtime image.
import { createServer } from 'node:http';
import express from 'express';
import { createRequestHandler } from '@react-router/express';
import { createHost, errorHandler } from '../server/app.ts';
import { fixtureClient } from './fixture.ts';

const client = fixtureClient();
const build = await import('../build/server/index.js' as string);
const assets = express.Router();
assets.use(
  '/assets',
  express.static('build/client/assets', { immutable: true, maxAge: '1y' }),
);
assets.use(express.static('build/client', { index: false }));
const app = createHost({ client, assets, rateMax: 10_000 });
app.use(
  createRequestHandler({
    build,
    getLoadContext: (_req, res) =>
      build.entry.module.createLoadContext({
        client,
        nonce: res.locals.nonce,
        requestId: res.locals.requestId,
      }),
  }),
);
app.use(errorHandler);
const server = createServer(app);
server.listen(Number(process.env.PORT ?? 3100), '127.0.0.1');
process.once('SIGTERM', () =>
  server.close(() => {
    void client.close();
  }),
);
process.once('SIGINT', () =>
  server.close(() => {
    void client.close();
  }),
);
