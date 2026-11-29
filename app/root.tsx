import '@mantine/core/styles.css';
import './styles.css';
import { useEffect } from 'react';
import {
  ColorSchemeScript,
  MantineProvider,
  useComputedColorScheme,
} from '@mantine/core';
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
        <meta name="theme-color" content="#ffffff" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="冻鳗花园" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="icon" href="/favicon.ico" />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="/apple-touch-icon.png"
        />
        <link rel="manifest" href="/site.webmanifest" />
        <title>冻鳗花园</title>
        <Meta />
        <Links />
      </head>
      <body>{children}</body>
    </html>
  );
}
function BrowserTheme() {
  const colorScheme = useComputedColorScheme('light');
  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', colorScheme === 'dark' ? '#1f1f1f' : '#ffffff');
  }, [colorScheme]);
  return null;
}
export default function Root() {
  const { nonce } = useLoaderData<typeof loader>();
  return (
    <>
      <ColorSchemeScript defaultColorScheme="auto" nonce={nonce} />
      <MantineProvider defaultColorScheme="auto" getStyleNonce={() => nonce}>
        <BrowserTheme />
        <Outlet />
      </MantineProvider>
      <ScrollRestoration nonce={nonce} />
      <Scripts nonce={nonce} />
    </>
  );
}
