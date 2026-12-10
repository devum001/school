import { expect, test } from '@playwright/test';
test('calendar shows late, half-day and exact short-hours with ARS eligibility', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/custom-calendar.html');
  const late = page.getByRole('button', { name: '07-12-2026', exact: false });
  const half = page.getByRole('button', { name: '08-12-2026', exact: false });
  const short = page.getByRole('button', { name: '09-12-2026', exact: false });
  await expect(late).toHaveClass(/hr-day-status-late/);
  await expect(late).toHaveCSS('background-color', 'rgb(249, 220, 121)');
  await expect(half).toHaveClass(/hr-day-status-half-day/);
  await expect(half).toContainText('20 min short');
  await expect(short).toHaveClass(/hr-day-status-short-hours/);
  await expect(short).toHaveCSS('background-color', 'rgb(255, 237, 213)');
  await expect(short).toContainText('20 min short');
  await late.click();
  await expect(
    page.getByRole('button', { name: 'Submit ARS', exact: true }).filter({ visible: true }),
  ).toBeDisabled();
  await short.click();
  await expect(
    page.getByRole('button', { name: 'Submit ARS', exact: true }).filter({ visible: true }),
  ).toBeEnabled();
  await half.click();
  await expect(
    page.getByRole('button', { name: 'Submit ARS', exact: true }).filter({ visible: true }),
  ).toBeEnabled();
  await page.screenshot({ path: '/tmp/custom-teacher-calendar.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(short.getByText('20 min short')).toBeVisible();
  await page.screenshot({ path: '/tmp/custom-teacher-calendar-mobile.png', fullPage: true });
});
