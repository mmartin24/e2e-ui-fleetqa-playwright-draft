import { test, expect } from '@playwright/test';

test('logged in session reaches dashboard @smoke', async ({ page }) => {
  await page.goto('/dashboard/home');
  await expect(page.getByTestId('banner-title')).toContainText('Welcome to Rancher');
});