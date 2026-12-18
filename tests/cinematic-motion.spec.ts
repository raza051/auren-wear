import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}

test('Garment Genesis plays once and hands off to the hero and storefront routes', async ({ page }) => {
  const errors = collectErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const states: string[] = [];
    Object.assign(window, { genesisScenes: states, routeCurtains: 0 });
    const add = (value: string | null) => { if (value && !states.includes(value)) states.push(value); };
    new MutationObserver(entries => {
      entries.forEach(entry => {
        if (entry.type === 'attributes' && entry.target instanceof HTMLDialogElement) {
          add(entry.oldValue);
          add(entry.target.getAttribute('data-scene'));
        }
        entry.addedNodes.forEach(node => {
          if (!(node instanceof HTMLElement)) return;
          const dialog = node.matches('.brand-preloader') ? node : node.querySelector('.brand-preloader');
          add(dialog?.getAttribute('data-scene') ?? null);
          if (node.matches('.route-curtain') || node.querySelector('.route-curtain')) {
            Reflect.set(window, 'routeCurtains', Number(Reflect.get(window, 'routeCurtains')) + 1);
          }
        });
      });
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-scene'] });
  });
  await page.goto('/', { waitUntil: 'commit' });
  const intro = page.getByRole('dialog', { name: 'Garment Genesis — 001' });
  await expect(intro).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
  await expect(intro).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, 'genesisScenes'))).toEqual(['blueprint', 'material', 'type', 'brand', 'handoff']);
  await expect(page.getByRole('heading', { name: 'NOT MADE TO FIT IN.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  await expect.poll(() => page.locator('.campaign-wall').evaluate(node => getComputedStyle(node).clipPath)).toMatch(/none|inset\(0%?\)/);
  await page.getByRole('link', { name: 'Shop Collection' }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByRole('heading', { name: 'SHOP ALL.' })).toBeVisible();
  await expect(page.locator('main')).toBeFocused();
  expect(await page.evaluate(() => Reflect.get(window, 'routeCurtains'))).toBe(1);
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'NOT MADE TO FIT IN.' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'NOT MADE TO FIT IN.' })).toBeVisible();
  await expect(intro).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('reduced motion has native access to anchors, collections and the garment study', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.brand-preloader, .pin-spacer, .route-curtain')).toHaveCount(0);
  await page.getByRole('link', { name: 'Scroll to the latest drop' }).click();
  await expect.poll(() => page.locator('#latest').evaluate(node => Math.round(node.getBoundingClientRect().top))).toBeGreaterThanOrEqual(54);
  await expect.poll(() => page.locator('#latest').evaluate(node => Math.round(node.getBoundingClientRect().top))).toBeLessThan(150);
  const rail = page.locator('.collection-rail');
  await rail.evaluate(node => { node.scrollLeft = node.scrollWidth; });
  await expect.poll(() => rail.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  await page.locator('.garment-stage').getByRole('button', { name: 'Shoulder & fit', exact: true }).click();
  await expect(page.locator('.viewer-detail').getByRole('heading', { name: 'Shoulder & fit' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});

test('desktop scrub reverses, manual garment choices persist, and the rail cleans up on navigation', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop pins are excluded from narrow layouts.');
  const errors = collectErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => sessionStorage.setItem('auren.genesis.v3', 'played'));
  await page.goto('/');
  await expect(page.locator('.viewer-frame .pin-spacer, .collection-journey-frame .pin-spacer')).toHaveCount(2);

  await page.evaluate(() => scrollTo(0, 385));
  const drift = () => page.locator('.campaign-figure').evaluate(node => parseFloat((node as HTMLElement).style.getPropertyValue('--hero-drift-scale')));
  await expect.poll(drift).toBeGreaterThan(1.018);
  await page.evaluate(() => scrollTo(0, 180));
  await expect.poll(drift).toBeLessThan(1.025);

  const study = page.locator('.viewer-frame');
  const studyPin = async (fraction: number) => study.evaluate((node, progress) => {
    const spacer = node.querySelector<HTMLElement>('.pin-spacer')!;
    const travel = spacer.offsetHeight - (spacer.firstElementChild as HTMLElement).offsetHeight;
    const headerOffset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    window.scrollTo({ top: spacer.getBoundingClientRect().top + scrollY - headerOffset + travel * progress, behavior: 'instant' });
  }, fraction);
  const detail = study.locator('.viewer-detail').getByRole('heading');
  await studyPin(.85);
  await expect(detail).toHaveText('Care');
  await studyPin(.55);
  await expect(detail).toHaveText('Shoulder & fit');
  await study.getByRole('button', { name: 'Fleece weight', exact: true }).click();
  await studyPin(.86);
  await expect(detail).toHaveText('Fleece weight');

  const manifesto = page.locator('.manifesto-copy');
  const finalWord = manifesto.locator('[data-text-piece]').last();
  const wordColor = () => finalWord.evaluate(node => getComputedStyle(node).color);
  const visitManifesto = (offset: number) => manifesto.evaluate((node, distance) =>
    scrollTo(0, scrollY + node.getBoundingClientRect().top + distance), offset);
  await visitManifesto(-(page.viewportSize()?.height ?? 900));
  await expect.poll(wordColor).toBe('rgb(130, 126, 115)');
  await visitManifesto(240);
  await expect.poll(wordColor).toBe('rgb(8, 8, 8)');
  await visitManifesto(-(page.viewportSize()?.height ?? 900));
  await expect.poll(wordColor).toBe('rgb(130, 126, 115)');

  const rail = page.locator('.collection-journey-frame');
  const railScroll = async (fraction: number) => rail.evaluate((node, progress) => {
    const spacer = node.querySelector<HTMLElement>('.pin-spacer')!;
    const travel = spacer.offsetHeight - (spacer.firstElementChild as HTMLElement).offsetHeight;
    window.scrollTo({ top: spacer.getBoundingClientRect().top + scrollY + travel * progress, behavior: 'instant' });
  }, fraction);
  const progress = () => rail.locator('.rail-progress').evaluate(node => Number((node as HTMLElement).style.getPropertyValue('--rail-progress')));
  await railScroll(.82);
  await expect.poll(progress).toBeGreaterThan(.65);
  await railScroll(.24);
  await expect.poll(progress).toBeLessThan(.4);
  const last = rail.locator('.collection-shot').last();
  await last.focus();
  await expect.poll(progress).toBeGreaterThan(.8);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/collections\//);
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.collection-rail .collection-shot')).toHaveCount(5);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(2000);
  expect(errors).toEqual([]);
});

test('garment scroll choreography runs at narrower desktop and touch widths', async ({ page }, info) => {
  const touch = info.project.name === 'mobile';
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1080, height: 740 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => sessionStorage.setItem('auren.genesis.v3', 'played'));
  await page.goto('/');
  const frame = page.locator('.viewer-frame');
  await expect(frame).toBeVisible();
  await expect(frame.locator('.pin-spacer')).toHaveCount(touch ? 0 : 1);
  const scrollToChapter = (progress: number) => frame.evaluate((node, fraction) => {
    const stage = node.querySelector<HTMLElement>('.garment-stage')!;
    const pin = node.querySelector<HTMLElement>('.pin-spacer');
    const top = node.getBoundingClientRect().top + scrollY;
    const offset = pin ? parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) : innerHeight * .72;
    const start = top - offset;
    const travel = pin ? pin.offsetHeight - stage.offsetHeight : stage.offsetHeight + innerHeight * .26;
    scrollTo({ top: start + travel * fraction, behavior: 'instant' });
  }, progress);
  const detail = frame.locator('.viewer-detail h3');
  const accent = () => frame.locator('.viewer-spec').evaluate(node =>
    parseFloat(getComputedStyle(node).getPropertyValue('--study-accent')));
  const hoodieScale = () => frame.locator('.viewer-scale').evaluate(node =>
    new DOMMatrixReadOnly(getComputedStyle(node).transform).a);

  await scrollToChapter(.16);
  await expect(detail).toHaveText('Fleece weight');
  await expect.poll(hoodieScale).toBeLessThan(.98);
  await scrollToChapter(.53);
  await expect(detail).toHaveText('Shoulder & fit');
  await expect.poll(hoodieScale).toBeGreaterThan(1.01);
  if (!touch) {
    const pin = frame.getByRole('button', { name: 'Shoulder & fit', exact: true });
    const box = await pin.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect.poll(() => pin.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    })).toBe(true);
  }
  await scrollToChapter(.86);
  await expect(detail).toHaveText('Care');
  await expect.poll(accent).toBeGreaterThan(73);
  await scrollToChapter(.19);
  await expect(detail).toHaveText('Fleece weight');
  await expect.poll(accent).toBeLessThan(28);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});

test('the brand scene waits for critical hero media before handing off', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Asset readiness uses the same intro across viewport sizes.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  let release = () => {};
  const ready = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/media\/v2\/hero-stage(?:-960)?\.webp$/, async route => {
    await ready;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'commit' });
    const intro = page.getByRole('dialog', { name: 'Garment Genesis — 001' });
    await expect(intro).toHaveAttribute('data-waiting', 'true');
    await expect(intro).toHaveAttribute('data-ready', '2');
    await expect(page.locator('.campaign-v2')).toHaveAttribute('data-intro-held', 'true');
    release();
    await expect(intro).toHaveCount(0);
    await expect(page.locator('.campaign-v2')).toHaveAttribute('data-stage', 'ready');
  } finally { release(); }
});

test('a failed critical image settles the intro and skipping restores scrolling', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Asset failure and escape use the same intro across viewport sizes.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('**/study-obsidian.webp', route => route.abort());
  await page.goto('/', { waitUntil: 'commit' });
  const intro = page.getByRole('dialog', { name: 'Garment Genesis — 001' });
  await expect(intro.locator('img')).toHaveAttribute('data-failed', 'true');
  await expect(intro).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'NOT MADE TO FIT IN.' })).toBeVisible();
  await page.evaluate(() => sessionStorage.removeItem('auren.genesis.v3'));
  await page.reload({ waitUntil: 'commit' });
  await intro.getByRole('button', { name: 'Skip intro' }).click();
  await expect(intro).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});
