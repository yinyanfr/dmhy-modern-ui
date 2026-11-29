import { spawn } from 'node:child_process';
import { once } from 'node:events';
import type { ListResult } from 'dmhy-get-api-unofficial';

// Explicit opt-in: a single real default query via the actual host, followed
// by SSR of the same query. The second entrypoint must reuse the shared cache.
const child = spawn(process.execPath, ['server.ts'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '0', NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const exit = once(child, 'exit');
const deadline = setTimeout(() => child.kill('SIGKILL'), 45_000);
let stderr = '';
let exitCode: unknown;
const events: {
  event?: string;
  type?: string;
  status?: string;
  port?: number;
}[] = [];
child.stderr.on('data', (chunk) => {
  stderr += chunk.toString();
});
try {
  const port = await new Promise<number>((resolve, reject) => {
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      let newline: number;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        try {
          const event = JSON.parse(line);
          events.push(event);
          if (event.event === 'listening') resolve(event.port);
        } catch {
          /* Never print upstream content or search terms. */
        }
      }
    });
    child.once('exit', () => reject(new Error('Host exited before readiness')));
  });
  const base = `http://127.0.0.1:${port}`;
  const response = await fetch(`${base}/api/list`);
  if (!response.ok)
    throw new Error(`API smoke failed: HTTP ${response.status}`);
  const result = (await response.json()) as ListResult;
  if (!result.data.length || !result.data.every((item) => item.id))
    throw new Error('Unexpected list result');
  const page = await fetch(base);
  const html = await page.text();
  if (
    !page.ok ||
    !html.includes(`${encodeURIComponent(result.data[0].id)}.html`)
  )
    throw new Error('SSR smoke failed');
  if (!events.some((event) => event.type === 'cache' && event.status === 'hit'))
    throw new Error('SSR did not reuse the API cache');
  console.log(
    JSON.stringify({
      count: result.data.length,
      meta: result.meta,
      ssr: page.status,
      sharedCacheHit: true,
    }),
  );
} finally {
  child.kill('SIGTERM');
  [exitCode] = await exit;
  clearTimeout(deadline);
}
if (exitCode !== 0)
  throw new Error(
    `Host failed graceful shutdown: ${exitCode}; ${stderr ? 'see server diagnostics' : 'no diagnostics'}`,
  );
