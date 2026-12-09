// Card #105: from 1 December to 31 January, pixel flakes fall over the pages, without catching a
// click; not in the games, nor without animations. « Neige de Noël » in the settings turns them
// off on this device, in their season only. The browser's clock is set for each step; the API's
// own clock does not matter here. The other journeys' browsers start with the snow turned off
// (playwright.config.ts): this one forgets that choice, as a device that never made it.
import { expect, test, type Page } from '@playwright/test';

import { createNewsroom, newPerson, orgIdOf } from './helpers';

const snow = (page: Page) => page.locator('[class*="snow"]');

/** The canvas as an image, to see the flakes move. */
const picture = (page: Page) =>
  snow(page)
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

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
  await main.getByRole('link', { name: 'Publier un prono' }).click();
  await expect(ines).toHaveURL(new RegExp(`/o/${orgId}/pronos/nouveau$`));

  // Not in a game, where a falling pixel could pass for the game's.
  await ines.goto(`/o/${orgId}/jeux/wordle`);
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(snow(ines)).toHaveCount(0);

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
