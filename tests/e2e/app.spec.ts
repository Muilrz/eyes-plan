import { chromium, expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';

const start = Date.parse('2026-12-07T08:00:00+08:00');

async function openApp(page: Page, now = start) {
  await page.clock.install({ time: now - 10_000 });
  await page.clock.pauseAt(now);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: '今日用药' })).toBeVisible();
}

test('首页打卡，以实际时间恢复，撤销后重新计算', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openApp(page);
  await expect(page.getByText('术后第 2 天')).toBeVisible();
  await expect(page.getByText('可以滴药', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '氯替泼诺混悬滴眼液' })).toBeVisible();
  await expect(page.locator('.hero-art img')).toHaveJSProperty('complete', true);
  await expect(page.locator('.hero-art img')).not.toHaveJSProperty('naturalWidth', 0);
  const confirm = page.getByRole('button', { name: '确认已滴药' });
  const buttonBox = (await confirm.boundingBox())!;
  const navBox = (await page.getByRole('navigation', { name: '主要导航' }).boundingBox())!;
  expect(buttonBox.y + buttonBox.height).toBeLessThan(navBox.y);
  await page.screenshot({ path: info.outputPath('今日用药.png') });
  await confirm.click();
  await expect(page.getByText('尚未达到用药间隔')).toBeVisible();
  await expect(page.locator('.time-line strong')).toHaveText('08:10');
  await expect(confirm).toBeDisabled();
  await page.reload();
  await expect(confirm).toBeDisabled();
  await expect(page.getByRole('heading', { name: '左氧氟沙星滴眼液' })).toBeVisible();
  await page.clock.fastForward(13 * 60_000 + 33_000);
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.locator('.time-line strong')).toHaveText('08:24');
  await page.getByRole('button', { name: '撤销上次打卡' }).click();
  await expect(page.locator('.time-line strong')).toHaveText('08:10');
  await expect(confirm).toBeEnabled();
  await page.clock.setSystemTime(start - 60_000);
  await page.clock.fastForward(1_000);
  await expect(confirm).toBeDisabled();
  await expect(page.getByText('请检查系统时间', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('生产版离线加载、记录持久化与安装资源', async ({ page, context, browserName, baseURL, channel }) => {
  await openApp(page);
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return Boolean(registration?.active && navigator.serviceWorker.controller);
  })).toBe(true);
  const response = await page.request.get('./manifest.webmanifest');
  const manifest = await response.json();
  expect(manifest.display).toBe('standalone');
  const appURL = new URL('./', page.url()).href;
  const manifestURL = response.url();
  for (const path of [manifest.id, manifest.start_url, manifest.scope]) {
    expect(new URL(path, manifestURL).href).toBe(appURL);
  }
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(appURL);
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: '192x192', purpose: 'any' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
  ]));
  for (const icon of manifest.icons) expect((await page.request.get(new URL(icon.src, manifestURL).href)).ok()).toBe(true);
  if (browserName === 'chromium') {
    const installation = await chromium.launchPersistentContext('', { baseURL, channel });
    try {
      const installPage = installation.pages()[0];
      await installPage.goto('./');
      const session = await installation.newCDPSession(installPage);
      await expect.poll(async () => (await session.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
    } finally {
      await installation.close();
    }
  }
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: '确认已滴药' }).click();
  await expect(page.getByText('尚未达到用药间隔')).toBeVisible();
  await page.reload();
  await expect(page.getByText('尚未达到用药间隔')).toBeVisible();
  await page.getByRole('link', { name: '疗程计划', exact: true }).click();
  await expect(page.getByRole('heading', { name: '用药甘特图' })).toBeVisible();
  await expect(page.getByText('1月3日预计停药 · 待医生确认')).toBeVisible();
});

test('补录、复查、JSON 备份和二次确认清除', async ({ page }, info) => {
  await openApp(page, start + 15 * 60_000);
  await page.getByRole('link', { name: '历史记录', exact: true }).click();
  await page.getByRole('button', { name: '补录', exact: true }).first().click();
  await page.getByLabel('实际日期和时间').fill('2026-12-07T08:03:00');
  await page.getByRole('button', { name: '保存记录' }).click();
  await expect(page.getByText('08:03:00 · 补录')).toBeVisible();
  await page.getByRole('link', { name: '疗程计划', exact: true }).click();
  await page.getByRole('button', { name: /术后 1 周/ }).click();
  await page.getByLabel('实际预约日期').fill('2026-12-14');
  await page.getByLabel('复查结果').fill('复查记录');
  await page.getByRole('button', { name: '保存复查' }).click();
  await expect(page.getByText('2026-12-14')).toBeVisible();
  await page.screenshot({ path: info.outputPath('疗程计划.png'), fullPage: true });
  await page.getByRole('link', { name: '设置', exact: true }).click();
  const downloadWait = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 JSON' }).click();
  const download = await downloadWait;
  const backup = info.outputPath('test-backup.json');
  await download.saveAs(backup);
  await page.getByRole('button', { name: '清除数据' }).click();
  await page.getByRole('button', { name: '继续', exact: true }).click();
  await expect(page.getByRole('heading', { name: '再次确认清除' })).toBeVisible();
  await page.getByRole('button', { name: '确认清除' }).click();
  await page.getByLabel('导入 JSON').setInputFiles(backup);
  await page.getByRole('button', { name: '确认导入' }).click();
  await page.getByRole('link', { name: '历史记录', exact: true }).click();
  await expect(page.getByText('08:03:00 · 补录')).toBeVisible();
});

test('窄屏深色特大字在四个页面均无横向溢出', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await openApp(page, Date.parse('2027-01-03T23:31:00+08:00'));
  await page.getByRole('link', { name: '设置', exact: true }).click();
  await page.getByLabel('主题').selectOption('dark');
  await page.getByLabel('字体大小').selectOption('extra');
  await expect(page.locator('html')).toHaveAttribute('data-font', 'extra');
  for (const name of ['设置', '历史记录', '疗程计划', '今日用药']) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await expect(page.getByText('8 号药停药日期待医生确认。')).toBeVisible();
  await page.locator('.next-dose').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('特大字深色.png') });
});

test('上传药品照片、保存医嘱和登记用完后切换', async ({ page }) => {
  await openApp(page);
  await page.locator('.dose-row').filter({ hasText: '玻璃酸钠' }).getByRole('button', { name: '选择', exact: true }).click();
  await page.getByRole('button', { name: '确认已滴药' }).click();
  await expect(page.getByText('已记录滴药时间。')).toBeVisible();
  await page.getByRole('link', { name: '设置', exact: true }).click();
  const anterior = page.locator('.med-editor').filter({ hasText: '0.3%玻璃酸钠' });
  await anterior.locator('summary').click();
  await anterior.getByRole('button', { name: '登记用完' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByLabel('药物间隔（分钟）').fill('12');
  const replacement = page.locator('.med-editor').nth(5);
  await replacement.locator('summary').click();
  await replacement.getByLabel('6号药实物照片').setInputFiles(resolve('public/icons/pwa-192.png'));
  await expect(replacement.getByAltText('6号药实物照片')).toBeVisible();
  await expect(page.getByLabel('药物间隔（分钟）')).toHaveValue('12');
  await page.getByRole('button', { name: '保存医嘱设置' }).click();
  await page.getByRole('link', { name: '今日用药', exact: true }).click();
  await expect(page.locator('.dose-row').filter({ hasText: '0.3%玻璃酸钠' })).toContainText('已完成');
  await expect(page.locator('.dose-row').filter({ hasText: '玻璃酸钠滴眼液' })).toHaveCount(1);
  await page.getByRole('button', { name: /中午/ }).click();
  await page.locator('.dose-row').filter({ hasText: '玻璃酸钠滴眼液' }).getByRole('button', { name: '选择', exact: true }).click();
  await expect(page.locator('.next-dose').getByAltText('6号药实物照片')).toBeVisible();
  await expect(page.locator('.time-line strong')).toHaveText('08:12');
});

test('另一时区恢复固定的实际时间，并按当地时钟显示下一时间', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium');
  const first = await browser.newContext({ timezoneId: 'Asia/Singapore', baseURL });
  const firstPage = await first.newPage();
  await openApp(firstPage);
  await firstPage.getByRole('button', { name: '确认已滴药' }).click();
  await expect(firstPage.getByText('尚未达到用药间隔')).toBeVisible();
  const state = await first.storageState();
  const second = await browser.newContext({ timezoneId: 'Asia/Tokyo', storageState: state, baseURL });
  try {
    const page = await second.newPage();
    await openApp(page, start + 60_000);
    await expect(page.locator('.local-date time')).toHaveText('09:01');
    await expect(page.locator('.time-line strong')).toHaveText('09:10');
    await page.getByRole('link', { name: '历史记录', exact: true }).click();
    await expect(page.getByText('08:00:00 · 实际滴药')).toBeVisible();
  } finally {
    await first.close();
    await second.close();
  }
});

