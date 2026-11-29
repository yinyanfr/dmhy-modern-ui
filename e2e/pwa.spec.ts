import { expect, test } from '@playwright/test';

test('online-only PWA has a valid manifest, icons and no offline worker', async ({
  page,
  context,
  request,
}) => {
  await page.goto('/?keyword=安装测试');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute(
    'href',
    '/site.webmanifest',
  );
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveAttribute(
    'href',
    '/apple-touch-icon.png',
  );
  await expect(
    page.locator('meta[name=apple-mobile-web-app-capable]'),
  ).toHaveAttribute('content', 'yes');
  const response = await request.get('/site.webmanifest');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain(
    'application/manifest+json',
  );
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: '/',
    name: '冻鳗花园',
    short_name: '冻鳗花园',
    start_url: '/',
    scope: '/',
    lang: 'zh-CN',
    display: 'standalone',
    prefer_related_applications: false,
  });
  // The app's identity and launch URL must not inherit the current search URL.
  const session = await context.newCDPSession(page);
  try {
    const parsed = await session.send('Page.getAppManifest');
    expect(parsed.errors).toEqual([]);
    expect(parsed.data).toBeTruthy();
    expect(JSON.parse(parsed.data!)).toEqual(manifest);
  } finally {
    await session.detach();
  }
  for (const [src, size] of [
    ['/android-chrome-192x192.png', 192],
    ['/android-chrome-512x512.png', 512],
    ['/apple-touch-icon.png', 180],
  ] as const) {
    const icon = await request.get(src);
    expect(icon.status()).toBe(200);
    expect(icon.headers()['content-type']).toContain('image/png');
    const png = await icon.body();
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    if (size !== 180)
      expect(manifest.icons).toContainEqual({
        src,
        sizes: `${size}x${size}`,
        type: 'image/png',
        purpose: 'any',
      });
  }
  expect(
    await page.evaluate(() =>
      navigator.serviceWorker
        .getRegistrations()
        .then((entries) => entries.length),
    ),
  ).toBe(0);
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await page.getByLabel('主题', { exact: true }).selectOption('dark');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute(
    'content',
    '#1f1f1f',
  );
  await page.getByLabel('主题', { exact: true }).selectOption('light');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute(
    'content',
    '#ffffff',
  );
  const document = await request.get('/?keyword=安装测试');
  const cacheControl = document.headers()['cache-control'];
  expect([
    ...new Set(cacheControl.split(',').map((value) => value.trim())),
  ]).toEqual(['no-store']);
  await page.goto('/missing');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute(
    'href',
    '/site.webmanifest',
  );
});
