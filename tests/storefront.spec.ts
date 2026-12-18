import { expect,test,type Page } from '@playwright/test';

async function fillShipping(page:Page){
  await page.getByLabel('Email address',{exact:true}).fill('buyer@example.test');
  await page.getByLabel('Full name').fill('Sample Buyer');
  await page.getByLabel('Address line 1').fill('1 Sample Street');
  await page.getByLabel('City',{exact:true}).fill('Lahore');
  await page.getByLabel('Province / State').fill('Punjab');
  await page.getByLabel('Postal code').fill('54000');
  await page.getByLabel('Phone number').fill('03001234567');
}

test('campaign, search, gallery, wishlist, persistent bag and simulated checkout',async({page},info)=>{
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.goto('/');
  await expect(page).toHaveTitle('AUREN WEAR — Beyond Ordinary.');
  await expect(page.getByRole('heading',{level:1})).toHaveText(/NOT MADE\s*TO FIT IN\./);
  await expect(page.locator('.hero-photo')).toBeVisible();
  await expect(page.getByRole('heading',{name:'LATEST DROP.'})).toBeVisible();
  await expect(page.locator('.featured .product-card')).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if(process.env.AUREN_SCREENSHOTS)await page.screenshot({path:process.env.AUREN_SCREENSHOTS+'/campaign-'+info.project.name+'.png'});
  await page.getByRole('link',{name:'Shop Collection'}).click();
  await expect(page.getByRole('heading',{name:'SHOP ALL.'})).toBeVisible();
  const mobile=info.project.name==='mobile';
  if(mobile)await page.getByRole('button',{name:'Filters',exact:true}).click();
  const filters=mobile?page.getByRole('dialog',{name:'Filters'}):page.locator('aside');
  await filters.getByRole('combobox',{name:'Color',exact:true}).selectOption('Washed Stone');
  await filters.getByRole('button',{name:'Apply filters'}).click();
  await expect(page).toHaveURL(/color=Washed\+Stone/);
  await page.getByRole('combobox',{name:'Sort by'}).selectOption('price-asc');
  await expect(page).toHaveURL(/sort=price-asc/);
  await page.getByRole('button',{name:'Search',exact:true}).click();
  const search=page.getByRole('dialog',{name:'Search the store'});
  await search.getByRole('textbox',{name:'Search products'}).fill('Concrete Signal');
  await search.getByRole('link',{name:'Concrete Signal Hoodie',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Concrete Signal Hoodie'})).toBeVisible();
  await page.getByRole('button',{name:'Show product view 2'}).click();
  await expect(page.getByRole('img',{name:'Concrete Signal Hoodie · view 2'})).toBeVisible();
  await page.getByRole('button',{name:'Open fullscreen gallery'}).click();
  await expect(page.getByRole('dialog',{name:'Concrete Signal Hoodie gallery'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'M',exact:true}).click();
  await page.getByRole('button',{name:'Save to wishlist',exact:true}).click();
  await expect(page.getByRole('button',{name:'Remove from wishlist',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Add to bag',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Your bag'})).toBeVisible();
  await page.getByRole('dialog').getByRole('link',{name:'View bag'}).click();
  await page.reload();
  await expect(page.getByRole('link',{name:'Concrete Signal Hoodie'})).toBeVisible();
  await page.getByRole('link',{name:'Checkout',exact:true}).click();
  await fillShipping(page);
  await page.getByLabel('Discount code').fill('AUREN10');
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(page.getByText('Code: AUREN10')).toBeVisible();
  await expect(page.getByRole('button',{name:'Place demo order'})).toBeEnabled();
  await page.getByRole('button',{name:'Place demo order'}).click();
  await expect(page.getByRole('heading',{name:'DEMO ORDER RECEIPT.'})).toBeVisible();
  await expect(page.getByText(/No payment was collected/)).toBeVisible();
  const number=await page.locator('.receipt h2').innerText();
  await page.locator('main').getByRole('link',{name:'Track your order'}).click();
  await page.getByLabel('Order number').fill(number);
  await page.getByLabel('Order email').fill('buyer@example.test');
  await page.getByRole('button',{name:'Track order'}).click();
  await expect(page.getByText('Fulfillment: confirmed')).toBeVisible();
  await page.goto('/wishlist');
  await expect(page.locator('.product-card').getByRole('link',{name:'Concrete Signal Hoodie'}).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('registration, local sign-in, sample order history and required public routes',async({page})=>{
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Sample Customer');
  await page.getByLabel('Email',{exact:true}).fill('customer-test@example.test');
  await page.getByLabel('New password').fill('test-only-password');
  await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Your profile'})).toBeVisible();
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByLabel('Email',{exact:true}).fill('customer-test@example.test');
  await page.getByLabel('Password',{exact:true}).fill('test-only-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText('customer-test@example.test',{exact:false})).toBeVisible();
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByRole('button',{name:'Use demo account'}).click();
  await page.getByRole('navigation',{name:'Account navigation'}).getByRole('link',{name:'Orders',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Order history'})).toBeVisible();
  await expect(page.getByRole('link',{name:/AW-DEMO0001/})).toBeVisible();
  for(const [path,title] of [['/collections','COLLECTIONS.'],['/collections/essentials','THE ESSENTIALS.'],['/search?q=hoodie','SEARCH.'],['/about','BEYOND ORDINARY.'],['/contact','CONTACT.'],['/size-guide','SIZE GUIDE.'],['/faq','FREQUENTLY ASKED QUESTIONS.'],['/lookbook','AFTER THE CITY SLEEPS.'],['/missing-demo-route','404. OUT OF FRAME.']]){
    await page.goto(path);
    await expect(page.getByRole('heading',{name:title,level:1})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
});

test('campaign motion survives deferred content and route transitions',async({page},info)=>{
  const desktop=info.project.name==='desktop';
  const failures:string[]=[];
  page.on('pageerror',error=>failures.push(error.message));
  await page.emulateMedia({reducedMotion:desktop?'no-preference':'reduce'});
  await page.goto('/');
  await expect(page.locator('.hero h1.hero-visible')).toBeVisible();
  await expect(page.locator('.brand-preloader')).toHaveCount(0);
  await expect(page.locator('.viewer')).toBeVisible();
  await expect(page.locator('.collection-rail > a')).toHaveCount(5);
  await expect(page.locator('.collection-journey-frame .pin-spacer')).toHaveCount(desktop?1:0);
  if(!desktop){
    const rail=page.locator('.collection-rail');
    await rail.evaluate(node=>{node.scrollLeft=node.scrollWidth;});
    await expect.poll(()=>rail.evaluate(node=>node.scrollLeft)).toBeGreaterThan(0);
  }
  if(desktop&&process.env.AUREN_SCREENSHOTS){
    await page.evaluate(()=>document.fonts.ready);
    await page.locator('.hero h1').evaluate(async element=>{await Promise.allSettled(element.getAnimations({subtree:true}).map(animation=>animation.finished));});
    await page.screenshot({path:process.env.AUREN_SCREENSHOTS+'/campaign-motion-desktop.png'});
  }
  await page.locator('.featured').getByRole('button',{name:'Quick add Auren 01 Hoodie'}).click();
  await page.getByRole('dialog',{name:/Select a size/}).getByRole('button',{name:'M',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Your bag'})).toBeVisible();
  await page.getByRole('dialog').getByRole('button',{name:'Close'}).click();
  await page.getByRole('link',{name:'Shop Collection'}).click();
  await expect(page.getByRole('heading',{name:'SHOP ALL.'})).toBeVisible();
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  expect(failures).toEqual([]);
});

test('storefront theme applies to shopping surfaces and persists across routes and reloads', async ({ page }) => {
  await page.goto('/');
  const root = page.locator('html');
  const switchToLight = page.getByRole('button', { name: 'Switch to light mode' });
  const switchToDark = page.getByRole('button', { name: 'Switch to dark mode' });
  await expect(root).toHaveAttribute('data-store-theme', 'dark');
  await switchToLight.click();
  await expect(root).toHaveAttribute('data-store-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 246, 242)');
  await expect(page.locator('.garment-stage')).toHaveCSS('color', 'rgb(23, 23, 20)');

  await page.getByRole('link', { name: 'Shop Collection' }).click();
  await expect(page.getByRole('heading', { name: 'SHOP ALL.' })).toBeVisible();
  await expect(page.locator('.page-heading')).toHaveCSS('color', 'rgb(23, 23, 20)');
  await page.reload();
  await expect(switchToDark).toBeVisible();
  await expect(root).toHaveAttribute('data-store-theme', 'light');

  await page.getByRole('button', { name: 'Open bag (0)' }).click();
  const drawer = page.getByRole('dialog', { name: 'Your bag' });
  await expect(drawer).toHaveCSS('background-color', 'rgb(255, 254, 250)');
  await drawer.getByRole('button', { name: 'Close' }).click();
  await switchToDark.click();
  await expect(root).toHaveAttribute('data-store-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(8, 8, 8)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});

test('light mode text and footer wordmark fill stay consistent on short and long routes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion:'no-preference' });
  await page.addInitScript(() => {
    localStorage.setItem('aw-storefront-theme','light');
    sessionStorage.setItem('auren.genesis.v3','played');
  });
  for (const route of ['/','/shop','/cart']) {
    await page.goto(route);
    await expect(page.locator('main h1')).toBeVisible();
    if (route !== '/') await expect(page.locator('.page-heading h1')).toHaveCSS('color','rgb(23, 23, 20)');
    await page.evaluate(() => window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
    const mark=page.locator('.footer-mark .kinetic-outline');
    await expect.poll(() => mark.evaluate(node => Number.parseFloat(getComputedStyle(node).getPropertyValue('--wordmark-fill')))).toBeGreaterThan(99);
    await expect(mark.locator('span')).toHaveCSS('color','rgb(23, 23, 20)');
  }
});
