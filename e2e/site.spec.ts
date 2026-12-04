import { expect, test } from '@playwright/test';

test('SSR, navigation, filters, clearing, history and pagination', async ({
  page,
}) => {
  const errors: string[] = [];
  const fetches: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('.data')) fetches.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '最新资源' })).toBeVisible();
  expect(fetches).toEqual([]);
  await page.getByRole('textbox', { name: '关键词' }).fill('动画%+');
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(page.locator('.title').first()).toContainText('动画%+');
  await page.getByRole('link', { name: '尝试下一页' }).click();
  await expect(page.locator('.pager')).toContainText('第 2 页');
  await page.goBack();
  await expect(page.locator('.pager')).toContainText('第 1 页');
  await page.getByRole('link', { name: '测试字幕组' }).click();
  await expect(page.locator('select[name=team_id]')).toHaveValue('999999');
  await page.locator('select[name=team_id]').selectOption('0');
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(page.locator('select[name=team_id]')).toHaveValue('0');
  await page.getByRole('link', { name: '重置', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '关键词' })).toHaveValue('');
  expect(errors).toEqual([]);
});
test('legacy layout has compact search, category tags and no hero', async ({
  page,
  isMobile,
  request,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('冻鳗花园');
  await expect(page.locator('.brand img')).toBeVisible();
  await expect(page.locator('.intro, .eyebrow')).toHaveCount(0);
  await expect(page.getByRole('search')).toBeVisible();
  await expect(page.getByRole('heading', { name: '最新资源' })).toBeVisible();
  await expect(page.locator('select[name=sort_id] option')).toHaveCount(20);
  await expect(page.locator('select[name=team_id] option')).toHaveCount(97);
  const apiOptions = await request.get('/api/options');
  expect(apiOptions.status()).toBe(200);
  const currentOptions = await apiOptions.json();
  expect(currentOptions.meta.snapshot).toBe('dmhy-2026-11-29');
  for (const [field, key] of [
    ['sort_id', 'categories'],
    ['team_id', 'groups'],
    ['order', 'orders'],
  ]) {
    expect(
      await page
        .locator(`select[name=${field}] option`)
        .evaluateAll((entries) =>
          entries.map((entry) => ({
            value: (entry as HTMLOptionElement).value,
            label: entry.textContent,
          })),
        ),
    ).toEqual(
      currentOptions.data[key].map(
        ({ value, label }: { value: string; label: string }) => ({
          value,
          label,
        }),
      ),
    );
  }
  expect(
    await page
      .locator('select[name=sort_id] option')
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      ),
  ).toEqual([
    '0',
    '2',
    '31',
    '3',
    '41',
    '42',
    '4',
    '43',
    '44',
    '15',
    '6',
    '7',
    '9',
    '17',
    '18',
    '19',
    '20',
    '21',
    '12',
    '1',
  ]);
  await expect(page.locator('.category-tag').first()).toBeVisible();
  await expect(page.locator('.group-tag').first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: '刷新', exact: true }),
  ).toBeVisible();
  const order = page.locator('select[name=order]');
  expect(
    await order.evaluate((element) => element.clientWidth),
  ).toBeGreaterThan(140);
  if (isMobile) {
    await expect(
      page.locator('.item-actions .mobile-only').first(),
    ).toBeVisible();
    await expect(page.locator('.uploader').first()).toBeHidden();
  } else {
    await expect(
      page.getByRole('link', { name: '打开磁力' }).first(),
    ).toBeVisible();
    await expect(page.locator('.uploader').first()).toBeVisible();
  }
});
test('SSR works without JavaScript and preserves full detail slug', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto('http://127.0.0.1:3100/?keyword=服务端');
    await expect(page.locator('.title').first()).toContainText('服务端');
    await expect(page.locator('.title').first()).toHaveAttribute(
      'href',
      '/topics/123_full_slug',
    );
    await page.locator('.title').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      '示例种子详情',
    );
  } finally {
    await context.close();
  }
});
test('clipboard failure has a manual fallback', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('denied')) },
      configurable: true,
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '复制', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('复制失败');
  await expect(page.getByRole('textbox', { name: '磁力链接' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '磁力链接' })).toHaveValue(
    /^magnet:/,
  );
});
test('selection, local sorting, copy, reset on new results, dark mode and mobile fit', async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.getByText('0 B', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全选', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '复制已选（1）' }),
  ).toBeEnabled();
  await page.getByRole('button', { name: '大小排序', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '大小排序：降序' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '复制已选（1）' }).click();
  await expect(page.getByRole('status')).toContainText('已复制 1 条');
  await page.getByRole('button', { name: '反选', exact: true }).click();
  await expect(
    page.getByRole('button', { name: '复制已选（0）' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '全选', exact: true }).click();
  await page.getByRole('link', { name: '尝试下一页' }).click();
  await expect(
    page.getByRole('button', { name: '复制已选（0）' }),
  ).toBeDisabled();
  await page.getByLabel('主题', { exact: true }).selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute(
    'data-mantine-color-scheme',
    'dark',
  );
  await page.reload();
  await expect(page.getByLabel('主题', { exact: true })).toHaveValue('dark');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test('empty, stale, errors, 404 and invalid query', async ({
  page,
  request,
}) => {
  await page.goto('/?keyword=empty');
  await expect(page.getByText('没有找到结果')).toBeVisible();
  await page.goto('/?keyword=stale');
  await expect(page.getByText('正在显示旧数据')).toBeVisible();
  await page.goto('/?keyword=error');
  await expect(
    page.getByRole('heading', { name: '暂时无法加载' }),
  ).toBeVisible();
  await page.goto('/?page=0');
  await expect(page.getByRole('heading', { name: '查询无效' })).toBeVisible();
  await page.goto('/missing');
  await expect(
    page.getByRole('heading', { name: '404 · 页面不存在' }),
  ).toBeVisible();
  expect((await request.get('/api/list?keyword=x&keyword=y')).status()).toBe(
    400,
  );
});
