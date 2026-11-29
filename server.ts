import { createServer } from 'node:http';
import express from 'express';
import { createDMHYClient } from 'dmhy-get-api-unofficial';
import type { ServerBuild } from 'react-router';
import type { RunnableDevEnvironment } from 'vite';
import type { createLoadContext } from './app/context.ts';
import { createHost, errorHandler } from './server/app.ts';
import { withSearchOptions } from './server/options.ts';

const development = process.argv.includes('--dev');
process.env.NODE_ENV ??= development ? 'development' : 'production';
// Set the mode before React Router imports React; otherwise React and the
// renderer can select different development/production implementations.
const { createRequestHandler } = await import('@react-router/express');
const { RouterContextProvider } = await import('react-router');
const logger = (event: unknown) => console.log(JSON.stringify(event));
// Fixture mode is a separate test entrypoint, never an environment switch here.
const client = withSearchOptions(
  createDMHYClient({
    onEvent: (event) => logger({ event: 'client', ...event }),
  }),
);
const previousSigtermListeners = new Set(process.listeners('SIGTERM'));
const vite = development
  ? await (
      await import('vite')
    ).createServer({ server: { middlewareMode: true }, appType: 'custom' })
  : undefined;
if (vite) {
  // The router config evaluator's non-middleware Vite helper must not exit
  // the process before this host drains requests and explicitly closes Vite.
  for (const listener of process.listeners('SIGTERM')) {
    if (
      !previousSigtermListeners.has(listener) &&
      listener.name === 'parentSigtermCallback'
    ) {
      process.removeListener('SIGTERM', listener);
    }
  }
}
const assets = express.Router();
if (vite) assets.use(vite.middlewares);
else {
  assets.use(
    '/assets',
    express.static('build/client/assets', {
      immutable: true,
      maxAge: '1y',
      index: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  assets.use(
    express.static('build/client', {
      maxAge: '1h',
      index: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      },
    }),
  );
}
const app = createHost({
  client,
  development,
  assets,
  logger,
  trustProxy: process.env.TRUST_PROXY?.split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  corsOrigins: process.env.CORS_ORIGINS?.split(',').filter(Boolean),
});
type HostBuild = ServerBuild & {
  entry: { module: { createLoadContext: typeof createLoadContext } };
};
const productionBuild = vite
  ? undefined
  : ((await import('./build/server/index.js' as string)) as HostBuild);
const getBuild = (): Promise<HostBuild> =>
  vite
    ? (vite.environments.ssr as RunnableDevEnvironment).runner.import(
        'virtual:react-router/server-build',
      )
    : Promise.resolve(productionBuild!);
app.use(
  createRequestHandler({
    build: getBuild,
    getLoadContext: async (_req, res) =>
      (await getBuild()).entry.module.createLoadContext(
        {
          client,
          nonce: res.locals.nonce,
          requestId: res.locals.requestId,
        },
        new RouterContextProvider(),
      ),
  }),
);
app.use(errorHandler);
const server = createServer(
  { requestTimeout: 45_000, headersTimeout: 15_000, maxHeaderSize: 16_384 },
  app,
);
server.setTimeout(45_000, (socket) => socket.destroy());
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw new Error('Invalid PORT');
server.listen(port, process.env.HOST ?? '127.0.0.1', () => {
  const address = server.address();
  logger({
    event: 'listening',
    port: typeof address === 'object' && address ? address.port : port,
    development,
  });
});
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => {
    server.closeAllConnections();
    process.exit(1);
  }, 10_000);
  deadline.unref();
  server.close(async () => {
    await client.close();
    await vite?.close();
    clearTimeout(deadline);
    process.exitCode = 0;
  });
  server.closeIdleConnections();
}
// Keep listeners installed while draining; signal-exit (used by the Vite
// watcher) otherwise sees the once-listener disappear and re-raises SIGTERM.
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
