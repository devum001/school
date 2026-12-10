import { expect, test } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    if (request.url().includes('/auth/csrf'))
      return route.fulfill({
        json: {
          status: 200,
          error: null,
          data: { csrfToken: `fixture.${Date.now() + 600000}.token` },
        },
      });
    if (request.url().includes('/hr/departments'))
      return route.fulfill({ json: { status: 200, error: null, data: [] } });
    if (request.method() === 'POST' || request.method() === 'PATCH') {
      const body = request.postDataJSON();
      return route.fulfill({
        json: {
          status: 200,
          error: null,
          data: {
            id: '111111111111111111111111',
            schoolId: '222222222222222222222222',
            code: body.cells[0],
            name: body.cells[1],
            status: 'active',
            revision: 5,
            teaching: true,
            attendanceSchedules: body.attendanceSchedule ? [body.attendanceSchedule] : [],
          },
        },
      });
    }
    return route.fulfill({ json: { status: 200, error: null, data: {} } });
  });
});
test('add teacher defaults to regular and can save a flexible hours schedule', async ({ page }) => {
  await page.goto('/tests/fixtures/teacher-schedule.html');
  await expect(page.getByLabel('Teacher attendance type')).toHaveValue('regular');
  await page.getByLabel('Staff name', { exact: true }).fill('New Teacher');
  await page.getByLabel('Staff code', { exact: true }).fill('T02');
  await page.getByLabel('Teacher attendance type').selectOption('custom');
  await page.getByLabel('How does this teacher work?').selectOption('flexible');
  await expect(page.getByLabel('Start time', { exact: true })).toHaveCount(0);
  await page.getByLabel('Required hours', { exact: false }).first().fill('4');
  await expect(page.getByLabel('Required hours', { exact: false })).toHaveCount(1);
  await page.getByLabel('Late after (optional)', { exact: false }).fill('12:15');
  await page.getByLabel('Half-day arrival cutoff (optional)').fill('14:00');
  await page.getByLabel('Joining Date', { exact: true }).fill('2026-12-01');
  await expect(page.getByLabel('Effective from', { exact: false })).toHaveValue('2026-12-01');
  const sent = page.waitForRequest(
    (r) => r.url().includes('/people/staff') && r.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Save staff', exact: true }).click();
  const payload = (await sent).postDataJSON();
  expect(payload.attendanceSchedule.mode).toBe('flexible');
  expect(payload.attendanceSchedule.effectiveFrom).toBe('2026-12-01');
  expect(
    payload.attendanceSchedule.days.find((d: { weekday: number }) => d.weekday === 1)
      .requiredMinutes,
  ).toBe(240);
  expect(
    payload.attendanceSchedule.days.every(
      (d: { requiredMinutes: number; lateAfter: string; halfDayAfter: string }) =>
        d.requiredMinutes === 240 && d.lateAfter === '12:15' && d.halfDayAfter === '14:00',
    ),
  ).toBe(true);
  await expect(page.locator('body')).toHaveAttribute('data-saved', '111111111111111111111111');
});
test('existing custom teacher can switch to regular with a future effective date', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/teacher-schedule.html?edit');
  await expect(page.getByLabel('Teacher attendance type')).toHaveValue('custom');
  await expect(page.getByLabel('Required hours', { exact: false })).toHaveValue('2');
  await page.getByLabel('Teacher attendance type').selectOption('regular');
  const effective = await page.getByLabel('Effective from', { exact: false }).inputValue();
  const sent = page.waitForRequest(
    (r) =>
      r.url().includes('/people/staff/111111111111111111111111/details') && r.method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Save staff', exact: true }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    revision: 4,
    attendanceSchedule: { mode: 'regular', days: [], effectiveFrom: effective },
  });
  await expect(page.locator('body')).toHaveAttribute('data-saved', '111111111111111111111111');
});
test('custom ARS requires a reason and lets an admin approve fewer hours', async ({ page }) => {
  await page.route('**/ars-fixture', (route) => route.fulfill({ json: {} }));
  await page.goto('/tests/fixtures/attendance-ars.html?custom&payrollApproved');
  await page.getByRole('button', { name: 'Request correction', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Submit ARS' })).toBeDisabled();
  await page.getByLabel('ARS reason').selectOption('forgot-out');
  await page.getByLabel('Hours actually attended', { exact: false }).fill('3');
  await page.getByLabel('Additional minutes', { exact: true }).fill('40');
  const requested = page.waitForRequest(
    (r) => r.url().endsWith('/ars-fixture') && r.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Submit ARS' }).click();
  expect((await requested).postDataJSON().body).toMatchObject({
    requestedMinutes: 220,
    reasonCode: 'forgot-out',
  });
  await page.getByRole('button', { name: 'Review request', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save decision' })).toBeDisabled();
  await page.getByLabel('Hours to approve', { exact: false }).fill('1');
  await page.getByLabel('Additional minutes to approve').fill('40');
  await page.getByLabel('Attendance to approve').selectOption('first-half');
  const approved = page.waitForRequest(
    (r) => r.url().endsWith('/ars-fixture') && r.method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Save decision' }).click();
  expect((await approved).postDataJSON().body).toMatchObject({
    acceptedMinutes: 100,
    acceptedPeriod: 'first-half',
    status: 'approved',
  });
});

test('individual working days can differ and can be reset to one common schedule', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/teacher-schedule.html');
  await page.getByLabel('Teacher attendance type').selectOption('custom');
  await page.getByLabel('Daily schedule setup').selectOption('individual');
  await expect(page.getByLabel('Start time', { exact: true })).toHaveCount(6);
  const monday = page.getByRole('group', { name: 'Monday', exact: true });
  const tuesday = page.getByRole('group', { name: 'Tuesday', exact: true });
  await monday.getByLabel('Start time', { exact: true }).fill('13:00');
  await expect(tuesday.getByLabel('Start time', { exact: true })).toHaveValue('12:00');
  await monday
    .getByRole('button', { name: 'Use these timings and hours for all working days' })
    .click();
  await expect(page.getByLabel('Daily schedule setup')).toHaveValue('same');
  await page.getByLabel('Daily schedule setup').selectOption('individual');
  await expect(tuesday.getByLabel('Start time', { exact: true })).toHaveValue('13:00');
});
