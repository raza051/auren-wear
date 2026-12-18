import { expect,test } from '@playwright/test';

test('the garment study, limited release and shoppable lookbook remain interactive',async({page},info)=>{
  await page.emulateMedia({reducedMotion:info.project.name==='desktop'?'no-preference':'reduce'});
  await page.goto('/');
  const garment=page.locator('.garment-stage');
  await garment.getByRole('button',{name:'Graphite',exact:true}).click();
  await expect(garment.getByRole('img',{name:'Auren 01 Hoodie in Graphite'})).toBeVisible();
  const care=garment.getByRole('button',{name:'Care',exact:true});
  await care.click();
  await expect(care).toHaveAttribute('aria-pressed','true');
  await expect(garment.getByRole('heading',{name:'Care',exact:true})).toBeVisible();

  const drop=page.getByRole('region',{name:'After Hours 01.'});
  await expect(drop.getByText(/demo schedule/i)).toBeVisible();
  await drop.getByRole('button',{name:'Notify me',exact:true}).click();
  const form=page.getByRole('dialog',{name:'Get release updates'});
  await form.getByLabel('Email for release notification').fill('edition-v2@example.test');
  await form.getByRole('button',{name:'Notify me',exact:true}).click();
  await expect(form.getByText('Signup saved in this demo.')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.locator('.magazine-section').getByRole('link',{name:'Shop auren 01',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Auren 01 Hoodie',exact:true})).toBeVisible();
});
