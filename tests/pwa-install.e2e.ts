import { expect, test } from '@playwright/test';

test('a cached native prompt is available on mount and consumed after installation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = window as Window & { __deferredPrompt?: unknown; promptCalls?: number };
    state.__deferredPrompt = {
      prompt: async () => {
        state.promptCalls = (state.promptCalls ?? 0) + 1;
      },
      userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    };
  });
  await page.goto('/tests/fixtures/pwa-install.html');
  await expect(page.getByTestId('prompt')).toHaveText('true');
  await page.getByRole('button', { name: 'Native install' }).click();
  await expect(page.getByTestId('installed')).toHaveText('true');
  await expect(page.getByTestId('prompt')).toHaveText('false');
  expect(await page.evaluate(() => (window as Window & { promptCalls?: number }).promptCalls)).toBe(
    1,
  );
});

test('a prompt arriving after mount updates the UI; dismissal leaves installation available', async ({
  page,
}) => {
  await page.goto('/tests/fixtures/pwa-install.html');
  await expect(page.getByTestId('prompt')).toHaveText('false');
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: 'dismissed', platform: 'web' }),
    });
    window.dispatchEvent(event);
  });
  await expect(page.getByTestId('prompt')).toHaveText('true');
  await page.getByRole('button', { name: 'Native install' }).click();
  await expect(page.getByTestId('prompt')).toHaveText('false');
  await expect(page.getByTestId('installed')).toHaveText('false');
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.getByTestId('installed')).toHaveText('true');
});

test('reopening installation instructions restores the device default tab', async ({ page }) => {
  await page.goto('/tests/fixtures/pwa-install.html');
  await page.getByRole('button', { name: 'Instructions' }).click();
  await expect(page.getByText('iPhone / iPad (Safari) · Step-by-Step Guide')).toBeVisible();
  await page.getByRole('button', { name: 'iPhone Chrome', exact: true }).click();
  await expect(page.getByText('iPhone (Google Chrome) · Step-by-Step Guide')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Instructions' }).click();
  await expect(page.getByText('iPhone / iPad (Safari) · Step-by-Step Guide')).toBeVisible();
});
