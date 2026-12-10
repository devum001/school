import { expect, test } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.route('**/manual-attendance-fixture', (route) => route.fulfill({ json: {} }));
});
test('fixed teacher correction suggests personal timings and submits the existing correction endpoint', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/manual-custom-attendance.html');
  await page.getByRole('radio', { name: 'Both times', exact: true }).check();
  await expect(page.getByLabel('Punch-in time', { exact: true })).toHaveValue('12:00');
  await expect(page.getByLabel('Punch-out time', { exact: true })).toHaveValue('16:00');
  await expect(page.getByText('4h required for this date.', { exact: false })).toBeVisible();
  const sent = page.waitForRequest('**/manual-attendance-fixture');
  await page.getByRole('button', { name: 'Save both times' }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    path: '/staff/teacher/attendance-times',
    body: { date: '2026-12-09', revision: 0, punchIn: '12:00', punchOut: '16:00' },
  });
  await expect(page.locator('body')).toHaveAttribute('data-saved', 'true');
});
test('flexible teacher can record actual hours and mark an absence from the same form', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/manual-custom-attendance.html?mode=flexible');
  await page.getByRole('radio', { name: 'Both times', exact: true }).check();
  await expect(page.getByLabel('Punch-in time', { exact: true })).toHaveValue('');
  await page.getByLabel('Punch-in time', { exact: true }).fill('14:00');
  await page.getByLabel('Punch-out time', { exact: true }).fill('16:00');
  let sent = page.waitForRequest('**/manual-attendance-fixture');
  await page.getByRole('button', { name: 'Save both times' }).click();
  expect((await sent).postDataJSON().body).toMatchObject({ punchIn: '14:00', punchOut: '16:00' });
  await page.getByRole('radio', { name: 'Mark absent', exact: true }).check();
  sent = page.waitForRequest('**/manual-attendance-fixture');
  await page.getByRole('button', { name: 'Mark absent', exact: true }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    path: '/staff/teacher/attendance',
    body: { status: 'absent' },
  });
});

test('authorized admin can mark paid leave with an explicit one-day deduction', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/manual-custom-attendance.html?mode=flexible&leaveAllowed');
  await page.getByRole('radio', { name: 'Mark leave', exact: true }).check();
  await expect(
    page.getByText('Records one full day of paid leave', { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel('Punch-in time', { exact: true })).toHaveCount(0);
  await page.getByLabel('Leave type').selectOption('sick');
  const sent = page.waitForRequest('**/manual-attendance-fixture');
  await page.getByRole('button', { name: 'Mark leave · use 1 day' }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    path: '/staff/teacher/attendance-leave',
    body: {
      date: '2026-12-09',
      revision: 0,
      action: 'mark',
      kind: 'sick',
    },
  });
});
test('marked leave can be removed, and marking is hidden without approval permission', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/manual-custom-attendance.html?leaveAllowed&markedLeave');
  await page.getByRole('radio', { name: 'Remove marked leave', exact: true }).check();
  await expect(
    page.getByText('an absence deduction may apply again', { exact: false }),
  ).toBeVisible();
  const sent = page.waitForRequest('**/manual-attendance-fixture');
  await page.getByRole('button', { name: 'Remove marked leave', exact: true }).click();
  expect((await sent).postDataJSON().body.action).toBe('cancel');
  await page.goto('/tests/fixtures/manual-custom-attendance.html');
  await expect(page.getByRole('radio', { name: 'Mark leave', exact: true })).toHaveCount(0);
});

test('admin explicitly applies an initial schedule to joining while backfilling attendance', async ({
  page,
}) => {
  await page.route('**/manual-attendance-fixture', (route) => route.fulfill({ json: {} }));
  await page.goto('/tests/fixtures/manual-custom-attendance.html?mode=flexible&initialGap');
  await page.getByLabel('Attendance date', { exact: true }).fill('2026-12-01');
  await page.getByLabel('Both times', { exact: true }).check();
  await expect(
    page.getByText('This earlier date currently uses school timings.', { exact: false }),
  ).toBeVisible();
  await page
    .getByRole('checkbox', {
      name: 'Apply the initial schedule from joining date when saving',
      exact: false,
    })
    .check();
  await expect(page.getByText('3h required for this date.', { exact: false })).toBeVisible();
  await page.getByLabel('Punch-in time', { exact: true }).fill('10:00');
  await page.getByLabel('Punch-out time', { exact: true }).fill('11:00');
  const sent = page.waitForRequest(
    (r) => r.url().endsWith('/manual-attendance-fixture') && r.method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Save both times' }).click();
  expect((await sent).postDataJSON().body).toMatchObject({
    date: '2026-12-01',
    punchIn: '10:00',
    punchOut: '11:00',
    applyInitialScheduleFromJoining: true,
    staffRevision: 0,
  });
});
