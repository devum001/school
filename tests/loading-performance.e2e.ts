import { expect, test } from '@playwright/test';
for (const local of [false, true]) {
  test(`${local ? 'local' : 'workspace'} loading has no flash or wait after completion`, async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.goto(`/tests/fixtures/loading-performance.html${local ? '?local' : ''}`);
    await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
    await page.getByRole('button', { name: 'Start first' }).click();
    await expect(page.locator('.loading-overlay-host[aria-busy="true"]')).toHaveCount(1);
    await expect(page.locator('.loading-overlay-content[inert]')).toHaveCount(1);
    await expect(page.locator('.loading-overlay-layer')).toHaveCount(0);
    await expect(page.locator('.loading-overlay-content').first()).toHaveCSS('filter', 'none');
    await page.getByRole('button', { name: 'Finish first' }).click();
    await page.clock.runFor(150);
    await expect(page.locator('.loading-overlay-layer')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Loaded action' })).toBeEnabled();
    await page.getByRole('button', { name: 'Start first' }).click();
    await page.clock.runFor(150);
    await expect(page.locator('.loading-overlay-layer')).toHaveCount(1);
    await expect(page.locator('.loading-overlay-content').first()).toHaveCSS('filter', 'blur(5px)');
    await expect(page.locator('.loading-overlay-content').first()).toHaveCSS('opacity', '0.72');
    await page.getByRole('button', { name: 'Finish first' }).click();
    // No advancing the clock: the old 140ms hold / 350ms exit must not remain.
    await expect(page.locator('.loading-overlay-layer')).toHaveCount(0);
    await expect(page.locator('.loading-overlay-host[aria-busy="true"]')).toHaveCount(0);
    await expect(page.locator('.loading-overlay-content').first()).toHaveCSS('filter', 'none');
    await expect(page.getByRole('button', { name: 'Loaded action' })).toBeEnabled();
  });
}
test('workspace stays blocked until every active panel finishes', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/tests/fixtures/loading-performance.html');
  await page.getByRole('button', { name: 'Start first' }).click();
  await page.getByRole('button', { name: 'Start second' }).click();
  await page.clock.runFor(150);
  await page.getByRole('button', { name: 'Finish first' }).click();
  await expect(page.locator('.loading-overlay-host[aria-busy="true"]')).toHaveCount(1);
  await expect(page.locator('.loading-overlay-layer')).toHaveCount(1);
  await page.getByRole('button', { name: 'Finish second' }).click();
  await expect(page.locator('.loading-overlay-layer')).toHaveCount(0);
});

test('ready pages and tabs do not trigger artificial shell loading', async ({ page }) => {
  // Exercise the normal browser path: the old timer skipped automated browsers.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'webdriver', { get: () => false }),
  );
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/tests/fixtures/loading-performance.html?shell');
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await page.getByRole('link', { name: 'Teachers', exact: true }).click();
  await expect(page.getByTestId('current-route')).toHaveText('/teachers');
  await expect(page.locator('.loading-overlay-host[aria-busy="true"]')).toHaveCount(0);
  await page.clock.runFor(150);
  await expect(page.locator('.loading-overlay-layer')).toHaveCount(0);
  await page.getByRole('link', { name: 'Attendance tab' }).click();
  await expect(page.getByTestId('current-route')).toHaveText('/teachers?tab=Attendance');
  await expect(page.locator('.loading-overlay-host[aria-busy="true"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start first' }).click();
  await page.clock.runFor(150);
  await expect(page.locator('.loading-overlay-layer')).toHaveCount(1);
  await expect(page.locator('.workspace-loading-host > .loading-overlay-content')).toHaveCSS(
    'filter',
    'blur(5px)',
  );
  await page.getByRole('button', { name: 'Finish first' }).click();
  await expect(page.locator('.loading-overlay-layer')).toHaveCount(0);
});
