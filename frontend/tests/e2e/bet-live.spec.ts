// Quickstart V2: two browsers on the same prono. A bet shows up at the other's in less than 2 s
// without reloading, a second bet and a stake below one laurel or above the balance are refused,
// and the prono closes once the simulated clock passes its closing time. Also measures SC-001: from opening the
// invitation link to the first bet in less than 2 minutes.
import { expect, test, type Page } from '@playwright/test';

import {
  advanceClock,
  call,
  createNewsroom,
  invitationPath,
  joinWith,
  newPerson,
  pot,
  resetClock,
} from './helpers';

/** The prono's answers, read from the page's session. */
async function optionIds(page: Page, orgId: string, pronoId: string): Promise<string[]> {
  const prono = await call(page, 'GET', `/orgs/${orgId}/pronos/${pronoId}`);
  return (prono.body.options as { id: string }[]).map((option) => option.id);
}

/** Posts a bet from the page itself, the way the interface would. */
async function postBet(page: Page, orgId: string, pronoId: string, body: object) {
  return call(page, 'POST', `/orgs/${orgId}/pronos/${pronoId}/bets`, body);
}

// Back to the real time: an earlier run may have moved the simulated clock forward.
test.beforeEach(resetClock);
test.afterEach(resetClock);

test('a bet shows up live, then the prono closes', async ({ browser }, testInfo) => {
  // Inès runs the newsroom and publishes a prono.
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = new URL(ines.url()).pathname.split('/')[2]!;
  const invitation = await invitationPath(ines);

  await ines.goto(`/o/${orgId}/pronos/nouveau`);
  await ines.getByLabel('LA QUESTION').fill('Qui gagnera le derby de dimanche ?');
  await ines.getByRole('textbox', { name: 'Choix 1' }).fill('OM');
  await ines.getByRole('textbox', { name: 'Choix 2' }).fill('OGC Nice');
  // A result expected before the closing: its picker starts at the closing, and the field says
  // why the prono is refused.
  const closing = await ines.getByLabel('CLÔTURE DES PRONOS').inputValue();
  const result = ines.getByLabel('RÉSULTAT ATTENDU (FACULTATIF)');
  await expect(result).toHaveAttribute('min', closing);
  await result.fill(`${closing.slice(0, 11)}08:00`);
  await ines.getByRole('button', { name: 'Publier le prono' }).click();
  await expect(
    ines.getByText('Le résultat ne peut pas être attendu avant la clôture des pronos.'),
  ).toBeVisible();
  await result.fill('');
  await ines.getByRole('button', { name: 'Publier le prono' }).click();
  await expect(ines.getByRole('heading', { name: 'Qui gagnera le derby' })).toBeVisible();
  const pronoPath = new URL(ines.url()).pathname;
  const pronoId = pronoPath.split('/').at(-1)!;
  await expect(ines.getByText("Personne n'a encore joué")).toBeVisible();

  // The stake starts at one laurel and goes neither below it nor above the balance, in the
  // interface or through the API.
  const stake = ines.getByRole('textbox', { name: 'Ta mise' });
  await expect(stake).toHaveValue('1');
  await expect(ines.getByRole('button', { name: 'Moins' })).toBeDisabled();
  await stake.fill('250');
  await stake.press('Tab');
  await expect(stake).toHaveValue('100');
  await expect(ines.getByRole('button', { name: 'Plus' })).toBeDisabled();
  // The pot shown counts the stake she would add: back to one laurel.
  await stake.fill('1');
  await expect(stake).toHaveValue('1');
  const [om] = await optionIds(ines, orgId, pronoId);
  const tooMuch = await postBet(ines, orgId, pronoId, { option_id: om, stake: 1000 });
  expect(tooMuch.status).toBe(409);
  expect(tooMuch.body).toMatchObject({ error: { code: 'insufficient_balance' } });
  const nothing = await postBet(ines, orgId, pronoId, { option_id: om, stake: 0 });
  expect(nothing.status).toBe(422);
  expect(nothing.body).toMatchObject({
    error: { code: 'validation_error', fields: { stake: 'too_low' } },
  });

  // Cami opens the invitation, joins and bets: SC-001 starts when the link opens.
  const started = Date.now();
  const cami = await newPerson(browser, testInfo, 'Camille', invitation);
  await joinWith(cami, 'Cami');
  await expect(cami.getByRole('heading', { name: /^La une de / })).toBeVisible();
  // Its name may end with the count of the notifications waiting.
  await cami.getByRole('link', { name: /^(LES )?ARTICLES(,|$)/ }).click();
  await cami.getByRole('link', { name: /Qui gagnera le derby/ }).click();
  await cami.getByRole('button', { name: /OGC Nice/ }).click();
  // The stake typed in: the pot shown follows it.
  await cami.getByRole('textbox', { name: 'Ta mise' }).fill('20');
  await expect(pot(cami, 20)).toBeVisible();
  await cami.getByRole('button', { name: /Valider mon prono/ }).click();
  await expect(cami.getByText('TON PRONO', { exact: true })).toBeVisible();
  const betAt = Date.now();
  expect(betAt - started).toBeLessThan(120_000);
  testInfo.annotations.push({ type: 'SC-001', description: `${betAt - started} ms` });

  // Inès sees it without reloading, in less than 2 s.
  const people = ines.getByRole('region', { name: 'Les pronostiqueurs' });
  await expect(people.getByText('Cami')).toBeVisible({ timeout: 2_000 });
  // Answers in mono capitals, as on the canvas.
  await expect(people).toContainText('OGC NICE');
  // Cami's 20 laurels, plus the one Inès would stake.
  await expect(pot(ines, 21)).toBeVisible();

  // Cami's choice is final, and her balance went down.
  await expect(cami.getByRole('button', { name: /Valider mon prono/ })).toHaveCount(0);
  const again = await postBet(cami, orgId, pronoId, { option_id: om, stake: 1 });
  expect(again.status).toBe(409);
  expect(again.body).toMatchObject({ error: { code: 'already_bet' } });

  // Past the closing time, the worker closes the prono and both pages follow.
  advanceClock('2d');
  await expect(ines.getByText('Les pronos sont clos', { exact: false })).toBeVisible({
    timeout: 5_000,
  });
  await expect(ines.getByRole('button', { name: /Valider mon prono/ })).toHaveCount(0);
  await expect(cami.getByText('Les pronos sont clos', { exact: false })).toBeVisible();
});
