import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';

// Starts the actual entrypoint and stops it after bounded health/invalid-query
// checks. Startup is event-driven; no polling or real upstream traffic.
const dev = process.argv.includes('--dev');
const server = spawn(
  process.execPath,
  ['server.ts', ...(dev ? ['--dev'] : [])],
  {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
const timer = setTimeout(() => server.kill('SIGKILL'), 30_000);
const exit = once(server, 'exit');
let exitCode: unknown;
let output = '';
server.stderr.on('data', (chunk) => {
  output += chunk.toString();
});
try {
  const address = await new Promise<number>((resolve, reject) => {
    let log = '';
    server.stdout.on('data', (chunk) => {
      log += chunk.toString();
      for (const line of log.split('\n')) {
        try {
          const event = JSON.parse(line);
          if (event.event === 'listening') resolve(event.port);
        } catch {
          /* incomplete JSON */
        }
      }
    });
    server.once('exit', () =>
      reject(new Error(output || 'Server exited before readiness')),
    );
  });
  const base = `http://127.0.0.1:${address}`;
  for (const [path, expected] of [
    ['/healthz', 200],
    ['/site.webmanifest', 200],
    ['/apple-touch-icon.png', 200],
    ['/api/options', 200],
    ['/api/list?page=0', 400],
    ['/?page=0', 400],
    ['/missing', 404],
  ] as const) {
    const response = await fetch(base + path);
    if (response.status !== expected)
      throw new Error(`${path}: ${response.status} instead of ${expected}`);
    const body = await response.text();
    if (path === '/site.webmanifest') {
      const manifest = JSON.parse(body);
      if (
        manifest.id !== '/' ||
        manifest.start_url !== '/' ||
        manifest.scope !== '/' ||
        manifest.display !== 'standalone'
      )
        throw new Error('PWA launch configuration missing');
    }
    if (path === '/api/options') {
      const options = JSON.parse(body);
      if (
        options.meta.snapshot !== 'dmhy-2026-11-29' ||
        options.data.categories.length !== 20 ||
        options.data.groups.length !== 97 ||
        options.data.orders.length !== 3
      )
        throw new Error('Current search-options snapshot missing');
    }
  }
  if (!dev) {
    const assets = readdirSync('build/client/assets');
    const asset = assets.find((file) => file.endsWith('.js'))!;
    const response = await fetch(`${base}/assets/${asset}`);
    if (!response.headers.get('cache-control')?.includes('immutable'))
      throw new Error('Static cache header missing');
    for (const file of assets.filter((file) => file.endsWith('.js'))) {
      const content = readFileSync(`build/client/assets/${file}`, 'utf8');
      if (
        /createDMHYClient|JSDOM|apicache|share\.dmhy\.org\/topics\/list/.test(
          content,
        )
      )
        throw new Error('Server dependency leaked into browser bundle');
    }
  }
  console.log(
    `${dev ? 'Development' : 'Production'} entrypoint offline smoke passed`,
  );
} finally {
  server.kill('SIGTERM');
  [exitCode] = await exit;
  clearTimeout(timer);
}
if (exitCode !== 0)
  throw new Error(`Server failed graceful shutdown: ${exitCode}\n${output}`);
