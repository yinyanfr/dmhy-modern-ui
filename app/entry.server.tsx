import { PassThrough } from 'node:stream';
import { createReadableStreamFromReadable } from '@react-router/node';
import { renderToPipeableStream } from 'react-dom/server';
import { ServerRouter } from 'react-router';
import type { RouterContextProvider, EntryContext } from 'react-router';
import { hostContext } from './context';

// The host uses the same evaluated module as the loaders, including during HMR.
export { createLoadContext } from './context';

export default function handleRequest(
  request: Request,
  status: number,
  headers: Headers,
  routerContext: EntryContext,
  context: RouterContextProvider,
) {
  const { nonce } = context.get(hostContext);
  return new Promise<Response>((resolve, reject) => {
    let shellRendered = false;
    const cleanup = () => {
      clearTimeout(timeout);
      request.signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      abort();
      cleanup();
    };
    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} nonce={nonce} />,
      {
        nonce,
        onAllReady() {
          shellRendered = true;
          const body = new PassThrough();
          body.on('close', cleanup);
          body.on('error', cleanup);
          headers.set('Content-Type', 'text/html; charset=utf-8');
          headers.set('Cache-Control', 'no-store');
          resolve(
            new Response(createReadableStreamFromReadable(body), {
              status,
              headers,
            }),
          );
          pipe(body);
        },
        onShellError(error) {
          cleanup();
          reject(error);
        },
        onError() {
          status = 500;
          if (shellRendered) console.error('SSR stream error');
        },
      },
    );
    const timeout = setTimeout(onAbort, 35_000);
    timeout.unref();
    request.signal.addEventListener('abort', onAbort, { once: true });
    if (request.signal.aborted) onAbort();
  });
}
