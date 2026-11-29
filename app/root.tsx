import '@mantine/core/styles.css';
import './styles.css';
import { ColorSchemeScript, MantineProvider } from '@mantine/core';
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
} from 'react-router';
import type { Route } from './+types/root';
import { hostContext } from './context';

export function loader({ context }: Route.LoaderArgs) {
  return { nonce: context.get(hostContext).nonce };
}
// Keep the document CSP nonce for subsequent style insertion/navigation.
export function shouldRevalidate() {
  return false;
}
export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="referrer" content="no-referrer" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="manifest" href="/site.webmanifest" />
        <title>冻鳗花园</title>
        <Meta />
        <Links />
      </head>
      <body>{children}</body>
    </html>
  );
}
export default function Root() {
  const { nonce } = useLoaderData<typeof loader>();
  return (
    <>
      <ColorSchemeScript defaultColorScheme="auto" nonce={nonce} />
      <MantineProvider defaultColorScheme="auto" getStyleNonce={() => nonce}>
        <Outlet />
      </MantineProvider>
      <ScrollRestoration nonce={nonce} />
      <Scripts nonce={nonce} />
    </>
  );
}
