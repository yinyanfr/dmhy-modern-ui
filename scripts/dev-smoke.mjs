import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { stat, utimes, writeFile, unlink } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

// Exercise the actual npm script, not just the server without its supervisor.
// Bounded observation windows catch Vite-generated-file restart loops.
const child = spawn('npm', ['run', 'dev'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
  detached: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
const exit = once(child, 'exit');
let output = '';
let buffer = '';
const starts = [];
const changed = new EventTarget();
child.stdout.on('data', (chunk) => {
  output += chunk;
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline);
    buffer = buffer.slice(newline + 1);
    try {
      const event = JSON.parse(line);
      if (event.event === 'listening') {
        starts.push(event.port);
        changed.dispatchEvent(new Event('start'));
      }
    } catch {
      /* Non-JSON supervisor/Vite output is retained for diagnostics. */
    }
  }
});
child.stderr.on('data', (chunk) => {
  output += chunk;
});
async function waitForStart(count) {
  while (starts.length < count) {
    const event = once(changed, 'start', {
      signal: AbortSignal.timeout(15_000),
    });
    await Promise.race([
      event,
      exit.then(() => {
        throw new Error(output);
      }),
    ]);
  }
}
const noise = `node_modules/.vite/dev-smoke-${process.pid}.ts`;
const styles = await stat('app/styles.css');
const contextModule = await stat('app/context.ts');
const host = await stat('server/query.ts');
const deadline = setTimeout(() => process.kill(-child.pid, 'SIGKILL'), 45_000);
try {
  await waitForStart(1);
  const base = `http://127.0.0.1:${starts[0]}`;
  // Invalid query renders SSR without accessing the real upstream.
  assert.equal((await fetch(`${base}/?page=0`)).status, 400);
  assert.equal((await fetch(`${base}/app/styles.css`)).status, 200);
  // Invalidate context keys too: the host must seed the current SSR module's
  // context, not a second native import or a stale pre-HMR context object.
  await utimes('app/context.ts', new Date(), new Date());
  await delay(1_000);
  assert.equal((await fetch(`${base}/?page=0`)).status, 400);
  assert.equal(starts.length, 1, output);
  await writeFile(noise, 'export {};\n');
  await utimes('app/styles.css', new Date(), new Date());
  await delay(4_000);
  assert.equal(starts.length, 1, output);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  assert.equal((await fetch(`${base}/app/styles.css`)).status, 200);
  // A host edit must still restart, once, and release the old listener.
  await utimes('server/query.ts', new Date(), new Date());
  await waitForStart(2);
  await delay(2_000);
  assert.equal(starts.length, 2, output);
  assert.equal(
    (await fetch(`http://127.0.0.1:${starts[1]}/healthz`)).status,
    200,
  );
  assert.doesNotMatch(
    output,
    /deprecat|Future Flag Warning|ExperimentalWarning/i,
  );
  console.log(
    'npm run dev: stable startup, Vite-only edits, host restart and warning checks passed',
  );
} finally {
  process.kill(-child.pid, 'SIGTERM');
  await exit;
  clearTimeout(deadline);
  await unlink(noise).catch(() => {});
  // Restore mtimes only after stopping the watcher; never rewrite user content.
  await utimes('app/styles.css', styles.atime, styles.mtime);
  await utimes('app/context.ts', contextModule.atime, contextModule.mtime);
  await utimes('server/query.ts', host.atime, host.mtime);
}
