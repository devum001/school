import { test, expect } from '@playwright/test';
test('demo communication stays local and preserves its template editor', async ({ page }) => {
  const backendCalls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/v1/')) backendCalls.push(request.url());
  });
  await page.goto('/settings?tab=Communication');
  await expect(page.getByRole('tab', { name: 'Channels', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'WhatsApp & billing' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Message Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Student Absent template', exact: true }).click();
  await page
    .getByLabel('Message Template', { exact: true })
    .fill('Please contact the school office about today’s absence.');
  await page.getByRole('button', { name: 'Save template', exact: true }).click();
  await page.reload();
  await expect(
    page.getByText('Please contact the school office about today’s absence.', { exact: true }),
  ).toBeVisible();
  expect(backendCalls).toEqual([]);
});
