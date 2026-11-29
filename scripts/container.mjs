import { spawnSync } from 'node:child_process';

function docker(args) {
  const result = spawnSync('docker', args, { stdio: 'inherit' });
  if (result.error || result.status !== 0)
    throw new Error(
      `docker ${args[0]} failed; Docker daemon must be available`,
    );
}
const name = `dmhy-smoke-${process.pid}`;
docker(['build', '-t', 'dmhy-modern-ui:smoke', '.']);
try {
  docker([
    'run',
    '-d',
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '--tmpfs',
    '/tmp',
    '--name',
    name,
    '-p',
    '127.0.0.1:3199:3000',
    'dmhy-modern-ui:smoke',
  ]);
  // No waiting/polling is needed: docker exec runs only local application code.
  docker([
    'exec',
    name,
    'node',
    '--input-type=module',
    '-e',
    `
    import { createServer } from 'node:http';
    import { existsSync } from 'node:fs';
    import { createHost, errorHandler } from './server/app.ts';
    import { createRequestHandler } from '@react-router/express';
    import { createDMHYClient } from 'dmhy-get-api-unofficial';
    import { withSearchOptions } from './server/options.ts';
    if (process.getuid() === 0 || existsSync('./test')) throw new Error('Unsafe runtime image');
    const client = withSearchOptions(createDMHYClient({ fetch: async () => { throw new Error('offline'); } }));
    const app = createHost({ client });
    const build = await import('./build/server/index.js');
    app.use(createRequestHandler({ build, getLoadContext: (_req, res) => build.entry.module.createLoadContext({ client, nonce: res.locals.nonce, requestId: 'container' }) }));
    app.use(errorHandler);
    const server = createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    try {
      for (const [path, expected] of [['/healthz', 200], ['/api/options', 200], ['/api/list?page=0', 400], ['/?page=0', 400], ['/', 502], ['/missing', 404]]) {
        const res = await fetch(base + path);
        const text = await res.text();
        if (res.status !== expected) throw new Error(path + ': ' + res.status + ' ' + text.slice(0, 100));
      }
      console.log('Container offline SSR/API smoke passed');
    } finally { await client.close(); server.closeAllConnections(); server.close(); }
  `,
  ]);
  // Also verify the image's normal entrypoint (health never contacts upstream).
  docker([
    'exec',
    name,
    'node',
    '-e',
    `fetch('http://127.0.0.1:3000/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))`,
  ]);
  docker(['stop', '--timeout', '15', name]);
} finally {
  docker(['rm', '-f', name]);
}
