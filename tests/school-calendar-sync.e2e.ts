import { expect, test } from '@playwright/test';
test('calendar dates and titles survive a separate browser session; failed saves do not mark holidays', async ({
  browser,
  baseURL,
}) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  let saved = { holidays: [] as string[], titles: {} as Record<string, string> };
  let rejectSave = false;
  for (const context of [first, second]) {
    await context.route('**/calendar-fixture', async (route) => {
      if (route.request().method() === 'PUT') {
        if (rejectSave) {
          await route.fulfill({ status: 500 });
          return;
        }
        saved = JSON.parse(route.request().postData()!);
      }
      await route.fulfill({ json: saved });
    });
    await context.route('https://date.nager.at/**', (route) => route.fulfill({ json: [] }));
  }
  const a = await first.newPage();
  const b = await second.newPage();
  const url = `${baseURL}/tests/fixtures/school-calendar.html`;
  await a.goto(url);
  await b.goto(url);
  const selectFirstDay = async (page: typeof a) =>
    page.locator('.calendar-day-cell').first().click();
  await selectFirstDay(a);
  await a.getByLabel('Holiday Reason / Title').fill('School anniversary');
  await a.getByRole('button', { name: 'Mark as Holiday', exact: true }).click();
  await expect(a.getByRole('dialog')).toHaveCount(0);
  expect(saved.holidays).toHaveLength(1);
  await b.getByRole('button', { name: 'Reload shared calendar' }).click();
  await expect(b.locator('.calendar-day-cell').first()).toContainText('School anniversary');
  await b.reload();
  await expect(b.locator('.calendar-day-cell').first()).toContainText('School anniversary');
  await selectFirstDay(b);
  await b.getByRole('button', { name: 'Remove Holiday', exact: true }).click();
  await expect(b.getByRole('dialog')).toHaveCount(0);
  expect(saved.holidays).toEqual([]);
  await a.getByRole('button', { name: 'Reload shared calendar' }).click();
  await expect(a.locator('.calendar-day-cell').first()).not.toContainText('School anniversary');
  rejectSave = true;
  await selectFirstDay(a);
  await a.getByLabel('Holiday Reason / Title').fill('Must not be saved');
  await a.getByRole('button', { name: 'Mark as Holiday', exact: true }).click();
  await expect(a.locator('.toast')).toContainText('Holiday save failed');
  await expect(a.getByRole('dialog')).toBeVisible();
  expect(saved.holidays).toEqual([]);
  await expect(a.locator('.calendar-day-cell').first()).not.toContainText('Must not be saved');
  await first.close();
  await second.close();
});
