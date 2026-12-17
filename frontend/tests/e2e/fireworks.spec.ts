// The New Year's fireworks: from 1 to 15 January, every year, a mini rocket goes up from wherever
// one clicks and bursts above it, without catching the click, and rockets go up and burst behind la
// une's title; not without animations. « Feux d'artifice du Nouvel An » in the settings turns them
// off on this device, in their days only. The browser's clock is set for each step; the API's own
// clock does not matter here. The other journeys' browsers start with the fireworks turned off
// (playwright.config.ts): this one forgets that choice, as a device that never made it.
import { expect, test, type Page } from '@playwright/test';

import { createNewsroom, newPerson, orgIdOf } from './helpers';

const clicks = (page: Page) => page.locator('[class*="fireworksClicks"]');
/** La une's title has one masthead for phones and one for computers: the one shown. */
const sky = (page: Page) => page.locator('[class*="fireworksSky"]').filter({ visible: true });

/** A canvas as an image, to see the sparks move. */
const picture = (layer: ReturnType<typeof clicks>) =>
  layer.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

test('the New Year’s fireworks burst on each click and on la une, and each device may turn them off', async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Gazette du réveillon', 'Inès');
  const orgId = orgIdOf(ines);
  const main = ines.getByRole('main');

  // On la une, on New Year's Day: rockets go up behind the title, unheard by screen
  // readers.
  await ines.evaluate(() => localStorage.removeItem('sibylle.fireworks'));
  await ines.clock.setFixedTime(new Date('2027-01-01T10:00:00+01:00'));
  await ines.goto(`/o/${orgId}`);
  await expect(sky(ines)).toHaveCount(1);
  await expect(sky(ines)).toHaveAttribute('aria-hidden', 'true');
  await expect(ines.locator('header:visible')).toContainText('Sibylle');
  const night = await picture(sky(ines));
  await expect.poll(() => picture(sky(ines))).not.toBe(night);

  // A click on the title bursts there; the sparks are over the page and let clicks through.
  await expect(clicks(ines)).toHaveCount(1);
  await expect(clicks(ines)).toHaveAttribute('aria-hidden', 'true');
  const calm = await picture(clicks(ines));
  await ines.locator('header:visible').click();
  await expect.poll(() => picture(clicks(ines))).not.toBe(calm);
  await main.getByRole('link', { name: 'Publier un prono' }).click();
  await expect(ines).toHaveURL(new RegExp(`/o/${orgId}/pronos/nouveau$`));

  // « Feux d'artifice du Nouvel An » turns them off on this device, and they stay off.
  await ines.goto('/compte');
  const choice = ines.getByRole('switch', { name: "Feux d'artifice du Nouvel An" });
  await expect(choice).toHaveAttribute('aria-checked', 'true');
  await expect(choice).toHaveAccessibleDescription(/jusqu'au 15 janvier/);
  await choice.click();
  await expect(choice).toHaveAttribute('aria-checked', 'false');
  await expect(clicks(ines)).toHaveCount(0);
  await ines.goto(`/o/${orgId}`);
  await expect(main.getByRole('heading', { name: 'La une de Gazette du réveillon' })).toBeVisible();
  await expect(sky(ines)).toHaveCount(0);
  await expect(clicks(ines)).toHaveCount(0);

  // Back on; then « Couper les animations » stops them too, which the switch says.
  await ines.goto('/compte');
  await choice.click();
  await expect(clicks(ines)).toHaveCount(1);
  await ines.getByRole('switch', { name: 'Couper les animations' }).click();
  await expect(clicks(ines)).toHaveCount(0);
  await expect(choice).toBeDisabled();
  await expect(choice).toHaveAccessibleDescription(
    "Les animations sont coupées : pas de feu d'artifice.",
  );
  await ines.getByRole('switch', { name: 'Couper les animations' }).click();
  await expect(clicks(ines)).toHaveCount(1);

  // Still on the night of 15 January; gone on 16 January, and so is the switch.
  await ines.clock.setFixedTime(new Date('2027-01-15T23:30:00+01:00'));
  await ines.reload();
  await expect(choice).toBeVisible();
  await expect(clicks(ines)).toHaveCount(1);
  await ines.clock.setFixedTime(new Date('2027-01-16T00:30:00+01:00'));
  await ines.reload();
  await expect(ines.getByRole('switch', { name: 'Couper les animations' })).toBeVisible();
  await expect(choice).toHaveCount(0);
  await expect(clicks(ines)).toHaveCount(0);
  await ines.goto(`/o/${orgId}`);
  await expect(main.getByRole('heading', { name: 'La une de Gazette du réveillon' })).toBeVisible();
  await expect(sky(ines)).toHaveCount(0);
});
