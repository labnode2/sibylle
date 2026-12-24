// Briefs (« brèves »): the editor writes one from « Articles » (choosing « Brèves »), with an
// image and the « En fond » presentation; published after the prono, it runs as la une's
// headline for the readers, who read it whole on its page; deleted, it leaves la une and the list.
// Under each brief, its discussion, as under a prono: live, with likes, counted on la une.
import { expect, test, type Page } from '@playwright/test';

import {
  advanceClock,
  call,
  createNewsroom,
  invitationPath,
  joinWith,
  newPerson,
  notes,
  orgIdOf,
  publishProno,
  resetClock,
} from './helpers';

test.beforeEach(resetClock);
test.afterEach(resetClock);

// A 1×1 PNG: the server re-encodes it as WebP.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('a brief on la une', async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const invitation = await invitationPath(ines);
  const cami = await newPerson(browser, testInfo, 'Camille', invitation);
  await joinWith(cami, 'Cami');
  await expect(cami.getByRole('heading', { name: /^La une de / })).toBeVisible();
  await publishProno(ines, orgId, { question: 'Qui gagne le baby-foot ?' });

  // Inès writes a brief from « Articles ».
  await ines
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: /^(LES )?ARTICLES(,|$)/ })
    .click();
  // « Articles » opens on the pronos: Inès chooses the briefs.
  await expect(ines.getByRole('link', { name: 'Nouveau prono' })).toBeVisible();
  await ines.getByRole('button', { name: 'Brèves' }).click();
  await ines.getByRole('link', { name: 'Nouvelle brève' }).click();
  await expect(ines.getByRole('heading', { name: 'Nouvelle brève' })).toBeVisible();
  await ines.getByText('En fond', { exact: true }).click();
  await expect(ines.getByRole('radio', { name: /En fond/ })).toBeChecked();
  await ines.getByLabel('IMAGE (FACULTATIF)').setInputFiles({
    name: 'machine.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  const preview = ines.getByRole('region', { name: 'APERÇU À LA UNE' });
  await expect(preview.locator('img')).toHaveAttribute('src', /\/uploads\//);
  await ines.getByLabel('TITRE', { exact: true }).fill('La machine à café est réparée');
  await ines.getByLabel('SOUS-TITRE (FACULTATIF)').fill('Après trois semaines de panne');
  await ines.getByLabel('TEXTE (FACULTATIF)').fill('Le premier café est offert.');
  await expect(
    preview.getByRole('heading', { name: 'La machine à café est réparée' }),
  ).toBeVisible();
  await ines.getByRole('button', { name: 'Publier la brève' }).click();
  await expect(notes(ines)).toContainText('Brève publiée.');
  await expect(
    ines.getByRole('heading', { level: 1, name: 'La machine à café est réparée' }),
  ).toBeVisible();

  // Cami finds it as la une's headline, the prono after it, and reads it on its page.
  await cami.goto(`/o/${orgId}`);
  const headline = cami.getByRole('region', { name: 'À la une' });
  await expect(headline).toContainText('À LA UNE · BRÈVE · PAR INÈS');
  await expect(headline).toContainText('Après trois semaines de panne');
  await expect(
    cami.getByRole('link', { name: /Qui gagne le baby-foot/ }).filter({ visible: true }),
  ).toBeVisible();
  await headline.getByRole('link', { name: 'La machine à café est réparée' }).click();
  await expect(cami.getByText('Le premier café est offert.')).toBeVisible();
  await expect(cami.getByRole('link', { name: 'Modifier' })).toHaveCount(0);
  await expect(cami.getByRole('button', { name: 'Supprimer la brève' })).toHaveCount(0);

  // Inès deletes it: it leaves the list and la une, where the prono runs again.
  await ines.getByRole('button', { name: 'Supprimer la brève' }).click();
  await ines.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(ines.getByText("Aucune brève pour l'instant.")).toBeVisible();
  await expect(ines.getByRole('button', { name: 'Brèves' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await cami.goto(`/o/${orgId}`);
  await expect(cami.getByRole('article', { name: 'À la une' })).toContainText(
    'Qui gagne le baby-foot ?',
  );
  await expect(cami.getByText('La machine à café est réparée')).toHaveCount(0);
});

test('a draft for its author alone, then a brief published later', async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const invitation = await invitationPath(ines);
  const cami = await newPerson(browser, testInfo, 'Camille', invitation);
  await joinWith(cami, 'Cami');
  await expect(cami.getByRole('heading', { name: /^La une de / })).toBeVisible();
  const list = `/o/${orgId}/pronos?type=breves`;

  // Inès keeps a draft: tagged in her list, unknown to Cami.
  await ines.goto(`/o/${orgId}/breves/nouvelle`);
  await ines.getByLabel('TITRE', { exact: true }).fill('Le pot est vendredi');
  await ines.getByRole('radio', { name: 'Brouillon' }).click();
  await ines.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(notes(ines)).toContainText('Brouillon enregistré.');
  await expect(ines.getByText('BROUILLON', { exact: true })).toBeVisible();
  const page = ines.url();
  await ines.goto(list);
  await expect(ines.getByRole('region', { name: 'MES BROUILLONS' })).toContainText(
    'Le pot est vendredi',
  );
  await cami.goto(page);
  await expect(cami.getByText("Cette brève n'existe plus.")).toBeVisible();

  // She schedules it: it waits under « Programmées ».
  await ines.goto(`${page}/modifier`);
  await ines.getByRole('radio', { name: 'Programmer' }).click();
  await ines.getByRole('button', { name: 'Programmer la brève' }).click();
  await expect(notes(ines)).toContainText('Brève programmée.');
  await ines.goto(list);
  await ines.getByRole('button', { name: 'PROGRAMMÉES' }).click();
  await expect(ines.getByRole('link', { name: /Le pot est vendredi/ })).toBeVisible();
  await cami.goto(list);
  await expect(cami.getByText("Aucune brève pour l'instant.")).toBeVisible();
  await expect(cami.getByRole('button', { name: 'PROGRAMMÉES' })).toHaveCount(0);

  // Its time comes: Cami's list takes it without reloading.
  advanceClock('2d');
  await expect(cami.getByRole('link', { name: /Le pot est vendredi/ })).toBeVisible();
  await expect(ines.getByText('Aucune brève programmée')).toBeVisible();
});

const discussion = (page: Page) => page.getByRole('region', { name: 'La discussion' });
const message = (page: Page, text: string) =>
  discussion(page).getByRole('listitem').filter({ hasText: text });

async function say(page: Page, text: string): Promise<void> {
  await discussion(page).getByLabel('TON MESSAGE').fill(text);
  await discussion(page).getByRole('button', { name: 'Publier' }).click();
  await expect(message(page, text)).toBeVisible();
}

test('members discuss a brief live, as a prono', async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const invitation = await invitationPath(ines);
  const cami = await newPerson(browser, testInfo, 'Camille', invitation);
  await joinWith(cami, 'Cami');
  const leo = await newPerson(browser, testInfo, 'Léo', invitation);
  await joinWith(leo, 'Léo');
  await expect(leo.getByRole('heading', { name: /^La une de / })).toBeVisible();
  const brief = await call(ines, 'POST', `/orgs/${orgId}/briefs`, {
    title: 'La machine à café est réparée',
    description: 'Le premier café est offert.',
  });
  expect(brief.status, JSON.stringify(brief.body)).toBe(201);
  const page = `/o/${orgId}/breves/${brief.body.id}`;

  // Both read the brief; Cami's message reaches Léo without reloading, and its count too.
  await cami.goto(page);
  await leo.goto(page);
  await expect(discussion(leo)).toContainText('Pas encore de message');
  await say(cami, 'Enfin ! Je ramène les croissants.');
  await expect(message(leo, 'croissants')).toContainText('Cami');
  await expect(discussion(leo).getByRole('heading', { name: 'La discussion' })).toBeVisible();
  await expect(discussion(leo)).toContainText(/La discussion\s*1/);

  // Léo likes it: Cami sees who did.
  await message(leo, 'croissants')
    .getByRole('button', { name: /^J'aime/ })
    .click();
  await expect(message(leo, 'croissants').getByRole('button', { name: /^J'aime/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(message(cami, 'croissants')).toContainText('Aimé par Léo');

  // La une and « Articles » count the messages.
  await say(leo, 'Et le sucre ?');
  await ines.goto(`/o/${orgId}`);
  await expect(ines.getByRole('region', { name: 'À la une' })).toContainText(
    'À LA UNE · BRÈVE · PAR INÈS · 2 MESSAGES',
  );
  await ines.goto(`/o/${orgId}/pronos?type=breves`);
  await expect(ines.getByText(/BRÈVE · PAR INÈS · \d\d:\d\d · 2 MESSAGES/)).toBeVisible();

  // The editor removes Léo's message; Cami deletes her own.
  await ines.goto(page);
  const sugar = message(ines, 'sucre');
  await sugar.getByRole('button', { name: 'Retirer' }).click();
  await sugar.getByRole('button', { name: 'Retirer' }).click();
  await expect(message(cami, 'sucre')).toHaveCount(0);
  const mine = message(cami, 'croissants');
  await mine.getByRole('button', { name: 'Supprimer' }).click();
  await mine.getByRole('button', { name: 'Supprimer' }).click();
  await expect(discussion(leo)).toContainText('Pas encore de message');
});
