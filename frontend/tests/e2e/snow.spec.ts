// Card #105: from 1 December to 31 January, pixel flakes fall behind every page, games and
// museum included, without catching a click; not without animations. They lie on the page's
// paper, from its top to its bottom, and go up with it as it scrolls. « Neige de Noël » in the
// settings turns them off on this device, in their season only. The browser's clock is set for
// each step; the API's own clock does not matter here. The other journeys' browsers start with
// the snow turned off (playwright.config.ts): this one forgets that choice, as a device that
// never made it.
import { expect, test, type Locator, type Page } from '@playwright/test';

import { createNewsroom, newPerson, orgIdOf } from './helpers';

const snow = (page: Page) => page.locator('[class*="snow"]');

/** The canvas as an image, to see the flakes move. */
const picture = (page: Page) =>
  snow(page)
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

/** Whether the snow is drawn over the middle of `target`: what the browser finds there, were the
 *  snow to catch clicks for a moment, is the snow's canvas only if it lies above. */
const snowOver = (target: Locator) =>
  target.evaluate((element) => {
    const layer = document.querySelector<HTMLElement>('[class*="snow"]')!;
    const box = element.getBoundingClientRect();
    layer.style.pointerEvents = 'auto';
    const found = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    layer.style.pointerEvents = '';
    return layer.contains(found);
  });

/** Where the snow lies on the page, and where its canvas is on the screen. */
const where = (page: Page) =>
  page.evaluate(() => {
    const layer = document.querySelector('[class*="snow"]')!.getBoundingClientRect();
    const canvas = document.querySelector('[class*="snow"] canvas')!.getBoundingClientRect();
    return {
      top: layer.top + window.scrollY,
      height: layer.height,
      page: document.documentElement.scrollHeight,
      covered: canvas.top <= 0 && canvas.bottom >= window.innerHeight,
    };
  });

test('the Christmas snow falls in its season, and each device may turn it off', async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Gazette des neiges', 'Inès');
  const orgId = orgIdOf(ines);
  const main = ines.getByRole('main');

  // On la une, in December: the flakes fall, unheard by screen readers, and let clicks through.
  await ines.evaluate(() => localStorage.removeItem('sibylle.snow'));
  await ines.clock.setFixedTime(new Date('2026-12-15T09:00:00+01:00'));
  await ines.goto(`/o/${orgId}`);
  await expect(snow(ines)).toHaveCount(1);
  await expect(snow(ines)).toHaveAttribute('aria-hidden', 'true');
  const before = await picture(ines);
  await expect.poll(() => picture(ines)).not.toBe(before);
  // Behind the page: its title and its links are drawn over the flakes.
  const publish = main.getByRole('link', { name: 'Publier un prono' });
  expect(await snowOver(main.getByRole('heading', { level: 1 }))).toBe(false);
  expect(await snowOver(publish)).toBe(false);
  await publish.click();
  await expect(ines).toHaveURL(new RegExp(`/o/${orgId}/pronos/nouveau$`));

  // In the games too, and in the museum.
  await ines.goto(`/o/${orgId}/jeux/wordle`);
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(snow(ines)).toHaveCount(1);
  await ines.goto(`/o/${orgId}/jeux/pixel/musee`);
  await expect(main.getByRole('heading', { name: 'Le musée' })).toBeVisible();
  await expect(snow(ines)).toHaveCount(1);

  // On the page from its top to its bottom: scrolled down, it went up with the page, and its
  // canvas came around the screen.
  await ines.goto('/compte');
  await expect(ines.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(snow(ines)).toHaveCount(1);
  const top = await where(ines);
  expect(top).toMatchObject({ top: 0, covered: true });
  expect(Math.abs(top.height - top.page)).toBeLessThanOrEqual(1);
  await ines.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await ines.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect.poll(() => where(ines)).toMatchObject({ top: 0, covered: true });

  // « Neige de Noël » turns it off on this device, and it stays off.
  await ines.goto('/compte');
  const choice = ines.getByRole('switch', { name: 'Neige de Noël' });
  await expect(choice).toHaveAttribute('aria-checked', 'true');
  await expect(choice).toHaveAccessibleDescription(/jusqu'au 31 janvier/);
  await expect(snow(ines)).toHaveCount(1);
  await choice.click();
  await expect(choice).toHaveAttribute('aria-checked', 'false');
  await expect(snow(ines)).toHaveCount(0);
  await ines.goto(`/o/${orgId}`);
  await expect(main.getByRole('heading', { name: 'La une de Gazette des neiges' })).toBeVisible();
  await expect(snow(ines)).toHaveCount(0);

  // Back on; then « Couper les animations » stops it too, which the switch says.
  await ines.goto('/compte');
  await choice.click();
  await expect(snow(ines)).toHaveCount(1);
  await ines.getByRole('switch', { name: 'Couper les animations' }).click();
  await expect(snow(ines)).toHaveCount(0);
  await expect(choice).toBeDisabled();
  await expect(choice).toHaveAccessibleDescription(
    'Les animations sont coupées : la neige ne tombe pas.',
  );
  await ines.getByRole('switch', { name: 'Couper les animations' }).click();
  await expect(snow(ines)).toHaveCount(1);

  // Still on the night of 31 January; gone on 1 February, and so is the switch.
  await ines.clock.setFixedTime(new Date('2027-01-31T23:30:00+01:00'));
  await ines.reload();
  await expect(choice).toBeVisible();
  await expect(snow(ines)).toHaveCount(1);
  await ines.clock.setFixedTime(new Date('2027-02-01T00:30:00+01:00'));
  await ines.reload();
  await expect(ines.getByRole('switch', { name: 'Couper les animations' })).toBeVisible();
  await expect(choice).toHaveCount(0);
  await expect(snow(ines)).toHaveCount(0);
  await ines.goto(`/o/${orgId}`);
  await expect(main.getByRole('heading', { name: 'La une de Gazette des neiges' })).toBeVisible();
  await expect(snow(ines)).toHaveCount(0);
});
