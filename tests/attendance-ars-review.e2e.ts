import { expect, test } from '@playwright/test';

test('teachers must select a reason; Other also needs an explanation', async ({ page }) => {
  const sent: { body: Record<string, unknown> }[] = [];
  await page.route('**/ars-fixture', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: {} });
  });
  await page.goto('/tests/fixtures/attendance-ars.html');
  await page.getByRole('button', { name: 'Request correction' }).click();
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: 'Submit ARS' });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('ARS reason').selectOption('other');
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('Explain the reason').fill('   ');
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('Explain the reason').fill('The attendance device stopped responding');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(dialog).toHaveCount(0);
  expect(sent[0].body).toMatchObject({
    reasonCode: 'other',
    reason: 'The attendance device stopped responding',
  });
  await page.getByRole('button', { name: 'Request correction' }).click();
  await page.getByLabel('ARS reason').selectOption('forgot-out');
  await page.getByRole('button', { name: 'Submit ARS' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(sent[1].body).toMatchObject({ reasonCode: 'forgot-out', reason: 'Forgot to punch out' });
});

test('admin explicitly approves half day against a full-day request and history shows both', async ({
  page,
}) => {
  let sent: { body: Record<string, unknown> } | undefined;
  await page.route('**/ars-fixture', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ json: {} });
  });
  await page.goto('/tests/fixtures/attendance-ars.html');
  await page.getByRole('button', { name: 'Review request' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Full day');
  await expect(dialog.getByRole('button', { name: 'Save decision' })).toBeDisabled();
  await dialog.getByLabel('Attendance to approve').selectOption('first-half');
  await dialog.getByRole('button', { name: 'Save decision' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent?.body).toMatchObject({
    status: 'approved',
    acceptedPeriod: 'first-half',
    reviewNote: '',
  });
  await page.getByRole('tab', { name: 'Past requests' }).click();
  const row = page.locator('tbody tr');
  await expect(row).toContainText('Full day');
  await expect(row).toContainText('Half day · first half');
});

test('failed approval stays open and rejection does not require duration or comment', async ({
  page,
}) => {
  let fail = true;
  let sent: { body: Record<string, unknown> } | undefined;
  await page.route('**/ars-fixture', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: fail ? 500 : 200, json: {} });
  });
  await page.goto('/tests/fixtures/attendance-ars.html');
  await page.getByRole('button', { name: 'Review request' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Attendance to approve').selectOption('full-day');
  await dialog.getByRole('button', { name: 'Save decision' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Unable to save');
  fail = false;
  await dialog.getByLabel('Decision', { exact: true }).selectOption('rejected');
  await expect(dialog.getByLabel('Attendance to approve')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save decision' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent?.body).toMatchObject({ status: 'rejected', reviewNote: '' });
  expect(sent?.body).not.toHaveProperty('acceptedPeriod');
});

test('approved payroll is explained before ARS approval and recorded in its history', async ({
  page,
}) => {
  await page.route('**/ars-fixture', (route) => route.fulfill({ json: {} }));
  await page.goto('/tests/fixtures/attendance-ars.html?payrollApproved');
  await page.getByRole('button', { name: 'Review request' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('note')).toContainText('Salary for this month is already approved');
  await expect(dialog.getByRole('note')).toContainText('separate adjustment in a later month');
  await dialog.getByLabel('Attendance to approve').selectOption('first-half');
  await dialog.getByRole('button', { name: 'Save decision' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('tab', { name: 'Past requests' }).click();
  await expect(page.locator('tbody tr')).toContainText('Half day · first half');
  await expect(page.locator('tbody tr')).toContainText('Approved salary unchanged');
});
