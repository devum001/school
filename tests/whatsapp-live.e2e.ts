import { expect, test, type Page } from '@playwright/test';
const api = 'http://127.0.0.1:3107/api/v1';
const dashboard = {
  config: { enabled: true, appId: '123456', configId: '654321', version: 'v27.0' },
  connection: { phone: '+91 98765 43210', name: 'Browser Test School', status: 'connected' },
  billing: {
    mode: 'meta-direct',
    balance: null,
    currency: null,
    managerUrl: 'https://business.facebook.com/wa/manage/',
  },
  usage: { since: '2026-12-01T00:00:00.000Z', counts: { delivered: 12, accepted: 2, failed: 1 } },
  classes: [
    { id: 'class12', name: 'Class 12' },
    { id: 'class2', name: 'Class 2' },
  ],
  sections: [{ id: 'section-a', classId: 'class2', name: 'A' }],
};
async function login(page: Page) {
  await page.goto('/settings');
  await page.getByLabel('Email', { exact: true }).fill('browser-owner@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Browser fixture passphrase 2026!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
}
async function mocks(page: Page) {
  const sends: Record<string, unknown>[] = [];
  await page.route(`${api}/schools/*/whatsapp**`, async (route) => {
    const url = new URL(route.request().url());
    let data: unknown = dashboard;
    if (url.pathname.endsWith('/templates'))
      data = [
        {
          id: 'notice',
          name: 'school_notice',
          language: 'en',
          category: 'UTILITY',
          components: [{ type: 'BODY', text: 'Hello {{1}}, school closes at {{2}}.' }],
        },
      ];
    if (url.pathname.endsWith('/recipients'))
      data = {
        items: [
          {
            id: '111111111111111111111111',
            name: 'Rahul Kumar',
            phone: '919876543210',
            personName: 'Parent Kumar',
            rawPhone: '9876543210',
          },
        ],
        nextCursor: null,
      };
    if (url.pathname.endsWith('/preview'))
      data = {
        count: 1,
        skipped: 0,
        previewHash: 'reviewed-fixture',
        samples: [{ name: 'Parent Kumar', phone: '919876543210' }],
      };
    if (url.pathname.endsWith('/messages')) {
      if (route.request().method() === 'POST') {
        sends.push(route.request().postDataJSON());
        data = { count: 1, batchId: 'fixture' };
      } else
        data = {
          items: sends.length
            ? [
                {
                  id: 'fixture',
                  name: 'Rahul Kumar',
                  phone: '919876543210',
                  template: 'school_notice',
                  status: 'accepted',
                  failure: '',
                  createdAt: '2026-12-08T10:00:00Z',
                },
              ]
            : [],
          nextCursor: null,
        };
    }
    await route.fulfill({ json: { data, status: 200, error: null } });
  });
  return sends;
}
test('school owner can review and queue WhatsApp messages with clear direct billing', async ({
  page,
}) => {
  const sends = await mocks(page);
  await login(page);
  let heavyReads = 0;
  page.on('request', (request) => {
    if (/\/communication(?:\?|$)/.test(request.url())) heavyReads++;
  });
  await page.goto('/notifications?tab=WhatsApp');
  await expect(page.getByRole('heading', { name: 'Payments & balance' })).toBeVisible();
  await expect(
    page.getByText('A live wallet balance is not available', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage payments & balance' })).toHaveAttribute(
    'href',
    'https://business.facebook.com/wa/manage/',
  );
  expect(heavyReads).toBe(0);
  await page.screenshot({ path: '/tmp/whatsapp-account-desktop.png', fullPage: true });
  await page.getByRole('tab', { name: 'Send messages' }).click();
  await expect(
    page.getByRole('combobox', { name: 'Class', exact: true }).locator('option'),
  ).toHaveText(['All classes', 'Class 2', 'Class 12']);
  await page.getByLabel('Select Rahul Kumar').check();
  await page.getByRole('button', { name: 'Choose message' }).click();
  await page
    .getByRole('combobox', { name: 'Message template', exact: true })
    .selectOption('notice');
  await page.getByLabel('Message field {{1}}', { exact: false }).fill('{name}');
  await page.getByLabel('Message field {{2}}', { exact: false }).fill('2 pm');
  await expect(page.getByRole('button', { name: 'Review recipients & message' })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'I confirm' }).check();
  await page.getByRole('button', { name: 'Review recipients & message' }).click();
  await expect(page.getByText('Hello Parent Kumar, school closes at 2 pm.')).toBeVisible();
  expect(sends).toHaveLength(0);
  await page.getByRole('button', { name: 'Send 1 messages' }).click();
  await expect(page.getByText('Accepted by Meta', { exact: true })).toBeVisible();
  expect(sends).toHaveLength(1);
  expect(sends[0]).toMatchObject({
    consent: true,
    previewHash: 'reviewed-fixture',
    recipientIds: ['111111111111111111111111'],
  });
  expect(sends[0]).not.toHaveProperty('phone');
});
test('mobile billing is readable and settings route reuses the WhatsApp workspace', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mocks(page);
  await login(page);
  await page.goto('/settings?tab=Communication&section=whatsapp');
  await expect(page.getByRole('heading', { name: 'Payments & balance' })).toBeVisible();
  await page.screenshot({ path: '/tmp/whatsapp-account-mobile.png', fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
});
test('disabled integration never opens Meta or invents a balance', async ({ page }) => {
  await page.route(`${api}/schools/*/whatsapp`, (route) =>
    route.fulfill({
      json: {
        status: 200,
        error: null,
        data: {
          ...dashboard,
          config: { enabled: false },
          connection: null,
          usage: { ...dashboard.usage, counts: {} },
        },
      },
    }),
  );
  await login(page);
  await page.goto('/notifications?tab=WhatsApp');
  await expect(page.getByRole('button', { name: 'Connect WhatsApp', exact: true })).toBeDisabled();
  await expect(
    page.getByText('WhatsApp is awaiting platform setup.', { exact: false }),
  ).toBeVisible();
});
