import { expect, test } from '@playwright/test';

test('direct storefront and admin routes survive a reload', async ({ page }) => {
  await page.goto('/product/auren-01');
  await expect(page.getByRole('heading', { name: 'Auren 01 Hoodie' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Auren 01 Hoodie' })).toBeVisible();

  await page.goto('/admin/login');
  await expect(page.getByRole('heading', { name: 'Commerce Command Center' })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByRole('link', { name: 'Open admin demo' }).click();
  await page.getByRole('button', { name: 'Enter demo console' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();

  await page.goto('/admin/demo/products');
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/demo\/products$/);
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();
});
