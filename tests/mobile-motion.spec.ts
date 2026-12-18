import { expect, test, type CDPSession, type Page } from '@playwright/test';

const widths = [320, 360, 390, 414, 430, 768];
const introScenes = ['blueprint', 'material', 'type', 'brand', 'handoff'];

async function swipe(cdp: CDPSession, from: [number, number], to: [number, number]) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1] }] });
  for (let step = 1; step <= 10; step++) {
    const position = 1 - (1 - step / 10) ** 1.5;
    const x = from[0] + (to[0] - from[0]) * position;
    const y = from[1] + (to[1] - from[1]) * position;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const readPosition = (page: Page) => page.evaluate(() => scrollY);
const railPosition = (page: Page) => page.locator('.collection-rail').evaluate(node => node.scrollLeft);
const setScroll = (page: Page, selector: string, viewportRatio: number) => page.locator(selector).evaluate((element, ratio) => {
  scrollTo({ top: scrollY + element.getBoundingClientRect().top - innerHeight * ratio, behavior: 'instant' });
}, viewportRatio);

test.describe('Mobile cinematic touch flow', () => {
  test.skip(({ isMobile }) => !isMobile, 'This matrix uses a touch-enabled viewport.');
  test.describe.configure({ mode: 'parallel' });

  for (const width of widths) {
    test(width + ' px retains the intro, scroll choreography and touch controls', async ({ page }, info) => {
      const height = width === 768 ? 1024 : 844;
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      await page.addInitScript(() => {
        const scenes = new Set<string>();
        Object.assign(window, { recordedScenes: scenes });
        const record = (dialog: Element) => { const scene = dialog.getAttribute('data-scene'); if (scene) scenes.add(scene); };
        new MutationObserver(entries => {
          for (const entry of entries) {
            if (entry.type === 'attributes' && entry.target instanceof Element) {
              if (entry.oldValue) scenes.add(entry.oldValue);
              record(entry.target);
            }
            for (const node of entry.addedNodes) {
              if (!(node instanceof HTMLElement)) continue;
              const dialog = node.matches('.brand-preloader') ? node : node.querySelector('.brand-preloader');
              if (dialog) record(dialog);
            }
          }
        }).observe(document, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-scene'] });
      });
      await page.goto('/', { waitUntil: 'commit' });
      const intro = page.getByRole('dialog', { name: 'Garment Genesis — 001' });
      await expect(intro).toBeVisible();
      await expect(intro).toHaveCount(0, { timeout: 8500 });
      expect(await page.evaluate(() => Array.from(Reflect.get(window, 'recordedScenes') as Set<string>))).toEqual(introScenes);
      await expect(page.locator('.campaign-v2')).toHaveAttribute('data-stage', 'ready');
      await expect.poll(() => page.locator('.campaign-wall').evaluate(node => getComputedStyle(node).clipPath)).toMatch(/none|inset\(0%?\)/);
      const headline = await page.locator('.campaign-line > span').evaluateAll(lines => lines.map(line => {
        const text = new Range();
        text.selectNodeContents(line);
        const glyphs = text.getBoundingClientRect();
        const mask = line.parentElement!.getBoundingClientRect();
        return glyphs.left >= mask.left - 1 && glyphs.right <= mask.right + 1;
      }));
      expect(headline).toEqual([true,true]);
      expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
      await expect(page.locator('.pin-spacer')).toHaveCount(0);
      if (width === 390) await page.screenshot({ path: info.outputPath('hero-390.png'), scale: 'css' });
      const touch = await page.context().newCDPSession(page);

      await swipe(touch, [width * .83,height * .72], [width * .83,height * .38]);
      await expect.poll(() => readPosition(page)).toBeGreaterThan(160);
      const parallax = () => page.locator('.campaign-figure').evaluate(node => parseFloat(getComputedStyle(node).getPropertyValue('--hero-drift-scale')));
      await expect.poll(parallax).toBeGreaterThan(1.008);

      const marquee = page.getByRole('button', { name: 'Pause marquee' });
      await marquee.tap();
      await expect(page.getByRole('button', { name: 'Play marquee' })).toBeVisible();
      await page.getByRole('button', { name: 'Play marquee' }).tap();

      const featured = page.locator('.drop-card .product-media img').first();
      await setScroll(page,'.drop-card:first-child .product-media',.82);
      const imageShift = () => featured.evaluate(node => parseFloat(getComputedStyle(node).getPropertyValue('--drop-image-shift')));
      const before = await imageShift();
      await swipe(touch, [width * .8,height * .73], [width * .8,height * .39]);
      await expect.poll(imageShift).toBeGreaterThan(before + .28);
      const latestText = page.locator('#latest-heading [data-text-piece]').first();
      await expect.poll(() => latestText.evaluate(node => new DOMMatrixReadOnly(getComputedStyle(node).transform).m42)).toBeCloseTo(0,1);
      await expect.poll(() => page.locator('.drop-card .product-media').first().evaluate(node => getComputedStyle(node).clipPath)).toMatch(/none|inset\(0%?\)/);

      await setScroll(page,'.garment-stage',.53);
      const heading = page.locator('.viewer-detail h3');
      await expect(heading).toHaveText('Fleece weight');
      const study = page.locator('.viewer-scale');
      const scaleBefore = await study.evaluate(node => new DOMMatrixReadOnly(getComputedStyle(node).transform).a);
      const hoodie = page.locator('.viewer-product.is-cutout');
      await expect.poll(() => hoodie.evaluate(node => getComputedStyle(node).animationPlayState)).toBe('running');
      await swipe(touch, [width * .11,height * .77], [width * .11,height * .46]);
      await expect.poll(() => study.evaluate(node => new DOMMatrixReadOnly(getComputedStyle(node).transform).a)).toBeGreaterThan(scaleBefore + .025);
      const shoulder = page.locator('.viewer-hotspot-plane').getByRole('button', { name: 'Shoulder & fit' });
      const specificationHeight = () => page.locator('.viewer-spec').evaluate(node => node.getBoundingClientRect().height);
      const detailHeight = await specificationHeight();
      await shoulder.tap();
      await expect(heading).toHaveText('Shoulder & fit');
      const hitArea = await shoulder.boundingBox();
      expect(hitArea?.width).toBeGreaterThanOrEqual(43);
      await page.locator('.viewer-hotspot-plane').getByRole('button', { name: 'Care' }).tap();
      await expect(heading).toHaveText('Care');
      expect(await specificationHeight()).toBeCloseTo(detailHeight,1);

      const rail = page.locator('.collection-rail');
      await setScroll(page,'.collection-rail',.21);
      const rect = await rail.boundingBox();
      expect(rect).not.toBeNull();
      const midY = Math.min(height * .65, rect!.y + rect!.height * .47);
      const y = await readPosition(page);
      const shift = () => rail.locator('.collection-shot').nth(1).evaluate(node => node.style.getPropertyValue('--native-rail-image-x'));
      const initialShift = await shift();
      await swipe(touch, [width * .86,midY], [width * .15,midY]);
      await expect.poll(() => railPosition(page)).toBeGreaterThan(75);
      await expect.poll(shift).not.toBe(initialShift);
      expect(Math.abs(await readPosition(page) - y)).toBeLessThan(35);
      await expect.poll(() => page.locator('.rail-progress').evaluate(node => Number(getComputedStyle(node).getPropertyValue('--rail-progress')))).toBeGreaterThan(0);
      if (width === 390) await page.screenshot({ path: info.outputPath('collections-390.png'), scale: 'css' });
      const next = page.getByRole('button', { name: 'Next collection' });
      await expect(next).toHaveAttribute('aria-disabled','false');
      const swiped = await railPosition(page);
      await next.tap();
      await expect.poll(() => railPosition(page)).toBeGreaterThan(swiped + 10);
      const advanced = await railPosition(page);
      await page.getByRole('button', { name: 'Previous collection' }).tap();
      await expect.poll(() => railPosition(page)).toBeLessThan(advanced - 10);

      await setScroll(page,'.collection-rail',.21);
      const railTop = await readPosition(page);
      await swipe(touch, [width * .5,height * .44], [width * .5,height * .16]);
      await expect.poll(() => readPosition(page)).toBeGreaterThan(railTop + 80);
      await setScroll(page,'.manifesto-copy h2',.79);
      const lastWord = page.locator('.manifesto-copy .kinetic-visual [data-text-piece]').last();
      await expect.poll(() => lastWord.evaluate(node => getComputedStyle(node).color)).toBe('rgb(130, 126, 115)');
      await swipe(touch, [width * .87,height * .8], [width * .87,height * .21]);
      if (width === 320) await swipe(touch, [width * .87,height * .74], [width * .87,height * .33]);
      await expect.poll(() => lastWord.evaluate(node => getComputedStyle(node).color)).not.toBe('rgb(130, 126, 115)');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const wordBounds = await page.locator('.manifesto-copy .kinetic-visual [data-text-piece]').evaluateAll(nodes => nodes.every(node => {
        const rect = node.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
      }));
      expect(wordBounds).toBe(true);
      const look = page.locator('.magazine-sheet').first();
      await look.evaluate(node => scrollTo({ top: scrollY + node.getBoundingClientRect().top - innerHeight * .82, behavior: 'instant' }));
      const lookShift = () => look.evaluate(node => parseFloat(getComputedStyle(node).getPropertyValue('--sheet-shift')));
      const initialLook = await lookShift();
      await swipe(touch, [width * .94,height * .77], [width * .94,height * .39]);
      await expect.poll(lookShift).toBeGreaterThan(initialLook + 1);
      expect(errors).toEqual([]);
    });
  }

  test('reduced motion keeps touch scrolling, collection controls and garment details', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('.brand-preloader, .pin-spacer')).toHaveCount(0);
    const touch = await page.context().newCDPSession(page);
    await swipe(touch, [310,650], [310,370]);
    await expect.poll(() => readPosition(page)).toBeGreaterThan(160);
    expect(await page.locator('.campaign-figure').evaluate(node => node.style.getPropertyValue('--hero-drift-scale'))).toBe('');
    await page.locator('.viewer-hotspot-plane').getByRole('button', { name: 'Care' }).tap();
    await expect(page.locator('.viewer-detail h3')).toHaveText('Care');
    await expect.poll(() => page.locator('.viewer-product.is-cutout').evaluate(node => getComputedStyle(node).animationName)).toBe('none');
    await page.getByRole('button', { name: 'Next collection' }).tap();
    await expect.poll(() => railPosition(page)).toBeGreaterThan(100);
    expect(await page.locator('.collection-shot').nth(1).evaluate(node => node.style.getPropertyValue('--native-rail-image-x'))).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});
