import { expect, test, type Page } from '@playwright/test';

async function demo(page:Page){
  await page.goto('/admin/');
  await page.getByRole('button',{name:'Enter demo console'}).click();
  await expect(page.getByRole('heading',{name:'Overview',exact:true})).toBeVisible();
}

test('operator can use command navigation, switch themes, and clear local alerts',async({page})=>{
  await demo(page);
  await page.keyboard.press('Control+k');
  const command=page.getByRole('dialog',{name:'Command palette'});
  const search=command.getByRole('combobox');
  await search.fill('Inventory');
  await expect(command.getByRole('option',{name:'Inventory',exact:true})).toBeVisible();
  await search.press('Enter');
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole('heading',{name:'Inventory',exact:true})).toBeVisible();
  const theme=page.getByRole('button',{name:'Switch to light theme'});
  await theme.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.reload();
  await expect(page.getByRole('button',{name:'Switch to dark theme'})).toBeVisible();
  await page.getByRole('button',{name:/Notifications, \d+ unread/}).click();
  const notifications=page.getByRole('dialog',{name:'Notifications'});
  await notifications.getByRole('button',{name:'Mark all as read'}).click();
  await notifications.getByLabel('Show').selectOption('Unread');
  await expect(notifications.getByText('You’re caught up.')).toBeVisible();
  await notifications.getByRole('button',{name:'Close'}).click();
  await expect(page.getByRole('button',{name:'Notifications, 0 unread'})).toBeVisible();
  await page.getByRole('button',{name:'Operator profile'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem',{name:'Account preferences'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Operator profile'})).toBeFocused();
});

test('catalog filtering, duplicate draft, bulk archive and CSV stock preview work',async({page},info)=>{
  test.skip(info.project.name==='mobile','Data operations share the same local adapter across viewports.');
  await demo(page);
  await page.goto('/admin/products');
  await page.getByRole('searchbox',{name:'Search products or SKUs'}).fill('Auren 01');
  await expect(page.getByRole('link',{name:'Auren 01 Hoodie',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Grid view'}).click();
  await expect(page.getByRole('heading',{name:'Auren 01 Hoodie'})).toBeVisible();
  await page.getByRole('button',{name:'Duplicate Auren 01 Hoodie'}).click();
  await expect(page.getByLabel('Product name')).toHaveValue('Auren 01 Hoodie (copy)');
  await page.getByRole('link',{name:'All products'}).click();
  await page.getByRole('searchbox',{name:'Search products or SKUs'}).fill('(copy)');
  await page.getByRole('checkbox',{name:'Select Auren 01 Hoodie (copy)',exact:true}).check();
  await page.getByRole('button',{name:'Archive selected'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Confirm archive'}).click();
  await expect(page.getByRole('row').filter({hasText:'(copy)'})).toContainText('archived');

  await page.goto('/admin/inventory');
  const row=page.getByRole('row').nth(1);
  const sku=await row.getByRole('cell').first().textContent();
  expect(sku).toBeTruthy();
  await page.getByRole('button',{name:'Import stock'}).click();
  await page.getByLabel('CSV preview').fill('SKU,Stock\n'+sku+',31');
  await page.getByRole('button',{name:'Validate stock changes'}).click();
  await expect(page.getByRole('dialog',{name:'Confirm stock changes'})).toContainText(sku!);
  await page.getByRole('button',{name:'Apply 1 changes'}).click();
  await page.getByRole('searchbox',{name:'Search stock'}).fill(sku!);
  await expect(page.getByRole('row').filter({hasText:sku!})).toContainText('31');
  await page.getByRole('button',{name:'Movement history'}).click();
  await expect(page.getByRole('row').filter({hasText:sku!})).toContainText('31');
});

test('saved content draft persists and explicitly publishing updates the storefront',async({page},info)=>{
  test.skip(info.project.name==='mobile','The publishing flow uses the same browser-local service on both projects.');
  await demo(page);
  await page.goto('/admin/content');
  const headline=page.getByLabel('Hero headline, line one');
  await headline.fill('AUREN STUDIO');
  await page.getByRole('button',{name:'Save draft'}).click();
  await expect(page.getByText('Draft saved in this browser.')).toBeVisible();
  await page.reload();
  await expect(headline).toHaveValue('AUREN STUDIO');
  await page.getByRole('button',{name:'Publish content',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Confirm publish'}).click();
  await expect(page.getByText('Campaign published to this browser’s storefront.')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'AUREN STUDIO TO FIT IN.'})).toBeVisible();
});

test('local staff, media and commercial settings persist without external actions',async({page},info)=>{
  test.skip(info.project.name==='mobile','Local service mutations are shared between desktop and mobile.');
  await demo(page);
  await page.goto('/admin/staff');
  await page.getByRole('button',{name:'Invite demo staff'}).click();
  const invitation=page.getByRole('dialog',{name:'Invite demo staff'});
  await invitation.getByLabel('Name').fill('Demo Product Lead');
  await invitation.getByLabel('Email').fill('product-lead@aurenwear.example');
  await invitation.getByLabel('Role').selectOption('Product Manager');
  await invitation.getByRole('button',{name:'Save demo assignment'}).click();
  await expect(page.getByRole('row').filter({hasText:'Demo Product Lead'})).toContainText('Product Manager');

  await page.goto('/admin/media');
  await page.locator('input[type=file]').setInputFiles('public/media/v2/grain.webp');
  await expect(page.getByText('Image saved in the demo library.')).toBeVisible();
  await page.getByRole('article').filter({has:page.getByRole('heading',{name:'grain.webp',exact:true})}).getByRole('button',{name:'Details'}).click();
  await page.getByRole('dialog').getByLabel('Alternative text').fill('Grain texture');
  await page.getByRole('button',{name:'Save metadata'}).click();
  await expect(page.getByText('Media details saved.')).toBeVisible();

  await page.goto('/admin/settings');
  await page.getByLabel('Business city').fill('Karachi');
  await page.getByRole('button',{name:'Save settings'}).click();
  await expect(page.getByText('Store settings saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Business city')).toHaveValue('Karachi');
});
