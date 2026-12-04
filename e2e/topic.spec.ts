import { expect, test } from '@playwright/test';

test('list title navigates in-page; back restores query and scroll', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/?keyword=测试&page=3');
  const title = page.locator('a.title').first();
  await expect(title).not.toHaveAttribute('target', '_blank');
  await title.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  await title.click();
  await expect(page).toHaveURL(/\/topics\/123_full_slug$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '示例种子详情',
  );
  await expect(page.getByText('目录/示例.mp4')).toBeVisible();
  await expect(page.getByText('[图片暂不支持：封面]')).toBeVisible();
  await expect(
    page.getByText('<script>alert("test")</script>', { exact: false }),
  ).toBeVisible();
  await expect(
    page.locator('.topic-description img, .topic-description script'),
  ).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/keyword=.*page=3/);
  await expect(
    page.getByRole('textbox', { name: '关键词', exact: true }),
  ).toHaveValue('测试');
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeCloseTo(scroll, 0);
  await page.locator('a.title').first().click();
  await page.getByRole('link', { name: '返回列表' }).click();
  await expect(page).toHaveURL(/keyword=.*page=3/);
  expect(errors).toEqual([]);
});

test('direct detail, refresh, missing data and errors', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:3100/'))
      external.push(request.url());
  });
  const response = await page.goto('/topics/123_Example%21');
  expect(response?.status()).toBe(200);
  expect(response?.headers()['cache-control']).toContain('no-store');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '示例种子详情',
  );
  await expect(
    page.getByRole('link', { name: '种子下载', exact: false }),
  ).toContainText('会员专用');
  await page.getByRole('link', { name: '返回列表' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/topics/124_unknown');
  await expect(page.getByText('原站未提供文件列表。')).toBeVisible();
  await page.goto('/topics/123_stale');
  await expect(page.getByRole('status')).toContainText(['正在显示旧数据', '']);
  const missing = await page.goto('/topics/404_missing');
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '资源不存在',
  );
  const failure = await page.goto('/topics/503_error');
  expect(failure?.status()).toBe(503);
  expect(failure?.headers()['retry-after']).toBe('5');
  const invalid = await page.goto('/topics/invalid');
  expect(invalid?.status()).toBe(400);
  expect(external).toEqual([]);
});

test('missing filenames preserve details and differ from absent or empty file lists', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const response = await page.goto('/topics/125_missing_name');
  expect(response?.status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '示例种子详情',
  );
  await expect(
    page.getByText('文件信息不完整：', { exact: false }),
  ).toBeVisible();
  await expect(page.getByText('原站未提供文件列表。')).toHaveCount(0);
  await expect(page.getByText('文件列表为空。')).toHaveCount(0);
  await expect(page.locator('.topic-files')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: '打开磁力', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: '种子下载', exact: false }),
  ).toBeVisible();
  await expect(page.getByText('[图片暂不支持：封面]')).toBeVisible();
  await page.goto('/topics/124_unknown');
  await expect(page.getByText('原站未提供文件列表。')).toBeVisible();
  await expect(
    page.getByText('文件信息不完整：', { exact: false }),
  ).toHaveCount(0);
  await page.goto('/topics/126_empty_files');
  await expect(page.getByText('文件列表为空。')).toBeVisible();
  await expect(
    page.getByText('文件信息不完整：', { exact: false }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('back restores sorting, selection and a nonzero scroll offset after detail reload', async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const from = '/?keyword=history&page=3&team_id=999999';
  await page.goto(from);
  await page.locator('.item input[type=checkbox]').first().check();
  await page.locator('.item input[type=checkbox]').last().check();
  await page.getByRole('button', { name: '大小排序', exact: true }).click();
  const order = await page.locator('a.title').allTextContents();
  const title = page.locator('a.title[href="/topics/123_full_slug"]');
  await title.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  expect(scroll).toBeGreaterThan(300);
  await title.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '示例种子详情',
  );
  await page.goBack();
  await expect(
    page.getByRole('button', { name: '大小排序：降序' }),
  ).toBeVisible();
  await expect(page.locator('a.title')).toHaveText(order);
  await expect(page.locator('.item input:checked')).toHaveCount(2);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeCloseTo(scroll, 0);
  await title.click();
  await expect(page).toHaveURL(/\/topics\/123_full_slug$/);
  await page.reload();
  const back = page.getByRole('link', { name: '返回列表' });
  await expect(back).toHaveAttribute('href', from);
  if (!isMobile) {
    const popupPromise = page.context().waitForEvent('page');
    await back.click({ button: 'middle' });
    const popup = await popupPromise;
    await expect(popup).toHaveURL(new URL(from, 'http://127.0.0.1:3100').href);
    await popup.close();
  }
  await back.click();
  await expect(page).toHaveURL(new URL(from, 'http://127.0.0.1:3100').href);
  await expect(
    page.getByRole('button', { name: '大小排序：降序' }),
  ).toBeVisible();
  await expect(page.locator('a.title')).toHaveText(order);
  await expect(page.locator('.item input:checked')).toHaveCount(2);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeCloseTo(scroll, 0);
  // PUSH to a new query must start clean; POP back must restore this entry.
  await page.getByRole('link', { name: '尝试下一页' }).click();
  await expect(page.locator('.item input:checked')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '大小排序', exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.locator('.item input:checked')).toHaveCount(2);
  await expect(
    page.getByRole('button', { name: '大小排序：降序' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('list history still works when session storage is denied', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new Error('denied');
      },
      configurable: true,
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '全选', exact: true }).click();
  await page.getByRole('button', { name: '大小排序', exact: true }).click();
  await page.locator('a.title[href="/topics/123_full_slug"]').click();
  await expect(page).toHaveURL(/\/topics\/123_full_slug$/);
  await page.goBack();
  await expect(page.locator('.item input:checked')).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: '大小排序：降序' }),
  ).toBeVisible();
});
