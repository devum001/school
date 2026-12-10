import { expect, test } from '@playwright/test';
test('owner sees a simple total and only short days on desktop and mobile', async ({ page }) => {
  await page.goto('/tests/fixtures/custom-calendar.html?hours&mode=flexible');
  const summary = page.getByRole('region', { name: 'Monthly working hours' });
  await expect(summary.getByRole('heading', { name: 'Time short this month' })).toBeVisible();
  await expect(summary.locator('.staff-hours-total')).toHaveText('4 hrs 40 min short');
  await expect(summary).toContainText('Across 3 days, including 1 absent day');
  await expect(summary).toContainText('Today is still open: 3 hrs left to complete');
  await expect(summary).toContainText('1 day needs attendance correction');
  await expect(summary.getByRole('row')).toHaveCount(4);
  await expect(summary.getByRole('row').filter({ hasText: '09-12-2026' })).toContainText(
    '20 min short',
  );
  await expect(summary.getByRole('button', { name: 'View attendance for 07-12-2026' })).toHaveCount(
    0,
  );
  await expect(summary.getByRole('button', { name: 'View attendance for 10-12-2026' })).toHaveCount(
    0,
  );
  await summary.getByRole('button', { name: 'View attendance for 09-12-2026' }).click();
  await expect(page.getByRole('region', { name: 'Selected day details' })).toContainText(
    '09-12-2026',
  );
  await page.screenshot({ path: '/tmp/staff-short-hours-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(summary.locator('.staff-hours-total')).toBeVisible();
  const shortRows = summary.locator('tbody tr');
  const first = await shortRows.nth(0).boundingBox();
  const second = await shortRows.nth(1).boundingBox();
  const lastCell = await shortRows.nth(0).locator('td').last().boundingBox();
  expect(first!.height).toBeGreaterThan(100);
  expect(lastCell!.y + lastCell!.height).toBeLessThanOrEqual(second!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: '/tmp/staff-short-hours-mobile.png', fullPage: true });
});
test('regular teacher calendar keeps its existing presentation', async ({ page }) => {
  await page.goto('/tests/fixtures/custom-calendar.html?hours&regular');
  await expect(page.getByRole('region', { name: 'Monthly working hours' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '09-12-2026', exact: false })).toBeVisible();
});
test('own fixed timings keep the attendance calendar without a monthly hours summary', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/custom-calendar.html?hours');
  await expect(page.getByRole('region', { name: 'Monthly working hours' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '07-12-2026', exact: false })).toHaveClass(
    /hr-day-status-late/,
  );
  await expect(page.getByRole('button', { name: '08-12-2026', exact: false })).toHaveClass(
    /hr-day-status-half-day/,
  );
});
