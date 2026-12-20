// Quickstart V5: the rankings (gold laurels all time, pronos won over the month, the season or all
// time), a live refresh after a result, and the end of the autumn season (simulated clock on
// 21 December 2026 at 00:00:30, Paris time), with its news: the ball, the coins, back to 100.
// The simulated clock starts on a fixed day of that autumn, whatever the real date: run from
// 14 December on, its jumps left the autumn too early.
import { expect, test, type Page } from '@playwright/test';

import {
  advanceClock,
  call,
  createNewsroom,
  invitationPath,
  joinWith,
  laurels,
  newPerson,
  orgIdOf,
  publishProno,
  resetClock,
  sibylle,
} from './helpers';

test.beforeEach(resetClock);
test.afterEach(resetClock);

// Monday 16 November 2026 at 12:00, Paris time: the newsroom opens in the autumn, a month before
// its end, the two pronos are played in November.
const START = '2026-11-16T12:00:00+01:00';

/** `days` days after START, for the pronos' closing times. */
function startPlus(days: number): string {
  return new Date(Date.parse(START) + days * 86_400_000).toISOString();
}

function option(prono: { options: { id: string; label: string }[] }, label: string): string {
  return prono.options.find((o) => o.label === label)!.id;
}

/** The ranking as shown: "rank pseudo value", with "(toi)" on the member's own line. */
async function board(page: Page): Promise<string[]> {
  return page
    .getByRole('table')
    .locator('tbody tr')
    .evaluateAll((rows) =>
      rows.map((row) => {
        const [rank, member, value] = Array.from(row.children) as HTMLElement[];
        const shown = value!.querySelector('span > span') ?? value!;
        const me = row.getAttribute('aria-current') === 'true' ? ' (toi)' : '';
        return `${rank!.textContent} ${member!.querySelector('a')!.textContent}${me} ${shown.textContent}`;
      }),
    );
}

async function bet(page: Page, orgId: string, pronoId: string, body: object): Promise<void> {
  const answer = await call(page, 'POST', `/orgs/${orgId}/pronos/${pronoId}/bets`, body);
  expect(answer.status, JSON.stringify(answer.body)).toBe(201);
}

async function resolve(page: Page, orgId: string, prono: { id: string }, answer: string) {
  const result = await call(page, 'POST', `/orgs/${orgId}/pronos/${prono.id}/resolve`, {
    correct_option_ids: [answer],
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
}

test('rankings, a live refresh and the end of the season', async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  sibylle('clock', 'set', START);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const invitation = await invitationPath(ines);
  const players: Record<string, Page> = {};
  for (const [name, pseudo] of [
    ['Camille', 'Cami'],
    ['Léo', 'Léo'],
  ] as const) {
    const page = await newPerson(browser, testInfo, name, invitation);
    await joinWith(page, pseudo);
    await expect(page.getByRole('heading', { name: /^La une de / })).toBeVisible();
    players[pseudo] = page;
  }
  const cami = players.Cami!;
  const leo = players.Léo!;

  // Cami bets first and wins: 20 base + 4 early bird + the pot of 20, minus her stake. The
  // ranking shows the green laurels, the starting balance included.
  const first = await publishProno(ines, orgId, {
    question: 'Nice ou Monaco samedi ?',
    closes_at: startPlus(3),
  });
  await bet(cami, orgId, first.id, { option_id: option(first, 'Nice'), stake: 10 });
  await bet(leo, orgId, first.id, { option_id: option(first, 'Monaco'), stake: 10 });
  advanceClock('4d');
  await resolve(ines, orgId, first, option(first, 'Nice'));

  // The leaderboard opens from la une's ranking.
  await cami.goto(`/o/${orgId}`);
  await cami.getByRole('link', { name: /Voir tout le classement/ }).click();
  await expect(cami.getByRole('heading', { name: 'Classement', level: 1 })).toBeVisible();
  await expect(cami.getByText(/^SAISON D'AUTOMNE 2026 · JUSQU'AU 20 DÉCEMBRE$/)).toBeVisible();
  await expect.poll(() => board(cami)).toEqual(['1 Cami (toi) 134', '2 Inès 100', '3 Léo 90']);

  const metric = cami.getByRole('group', { name: 'Classer par' });
  const period = cami.getByRole('group', { name: 'Période' });
  await metric.getByRole('button', { name: 'PRONOS GAGNÉS' }).click();
  await expect
    .poll(() => board(cami))
    .toEqual(['1 Cami (toi) 1 prono', '2 Inès 0 prono', '2 Léo 0 prono']);
  for (const name of ['MOIS', 'DEPUIS TOUJOURS', 'SAISON']) {
    await period.getByRole('button', { name }).click();
    await expect(period.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(() => board(cami))
      .toEqual(['1 Cami (toi) 1 prono', '2 Inès 0 prono', '2 Léo 0 prono']);
  }
  await expect(
    cami.getByRole('table', { name: /PRONOS GAGNÉS · SAISON D'AUTOMNE 2026/ }),
  ).toBeVisible();
  await metric.getByRole('button', { name: "LAURIERS D'OR" }).click();
  // The gold laurels are what each one has as of now: all time only.
  await expect(period.getByRole('button')).toHaveText(['DEPUIS TOUJOURS']);
  await expect(cami.getByRole('table', { name: "LAURIERS D'OR · DEPUIS TOUJOURS" })).toBeVisible();

  // Léo watches the ranking while his win is published: it moves without reloading.
  await leo.goto(`/o/${orgId}/classement`);
  await expect.poll(() => board(leo)).toEqual(['1 Cami 134', '2 Inès 100', '3 Léo (toi) 90']);
  // The simulated clock is already 4 days ahead: close 3 days from then.
  const second = await publishProno(ines, orgId, {
    question: 'Le pot aura-t-il lieu ?',
    closes_at: startPlus(7),
  });
  // Léo's laurel comes back with the pot: 90 − 1 + 20 base + 4 early bird + 1.
  await bet(leo, orgId, second.id, { option_id: option(second, 'Nice'), stake: 1 });
  advanceClock('4d');
  await resolve(ines, orgId, second, option(second, 'Nice'));
  await expect.poll(() => board(leo)).toEqual(['1 Cami 134', '2 Léo (toi) 114', '3 Inès 100']);

  // Sessions last 30 days from their last use: stop on the way, where each one slides forward,
  // so that the jump to the end of the season does not sign anybody out.
  sibylle('clock', 'set', '2026-12-01T12:00:00+01:00');
  for (const page of [ines, cami, leo])
    expect((await call(page, 'GET', `/orgs/${orgId}`)).status).toBe(200);

  // The end of autumn, every bet settled: gold laurels engraved, everyone back to the starting
  // balance.
  sibylle('clock', 'set', '2026-12-21T00:00:30+01:00');
  expect(sibylle('seasons', 'close', '--org', orgId)).toContain('close_finished_seasons: 1');
  // Run again (a restarted worker): nothing is paid twice.
  expect(sibylle('seasons', 'close', '--org', orgId)).toContain('close_finished_seasons: 0');

  // The news of the season's end shows at once on the open pages: the ball and its rank, the gold
  // laurels turned into as many coins, and everyone back to the starting balance.
  const news = cami.getByRole('dialog', { name: 'Félicitations pour ta saison\u00a0!' });
  await expect(news).toBeVisible();
  await expect(news).toContainText('FIN DE LA SAISON · AUTOMNE 2026');
  await expect(news).toContainText('Tu termines à la 1re place sur 2');
  await expect(news).toContainText('Tes lauriers en or deviennent 134 pièces');
  await expect(news).toContainText("L'hiver commence\u00a0: tout le monde repart à 100 lauriers");
  await news.getByRole('button', { name: "C'est parti\u00a0!" }).click();
  await expect(news).toBeHidden();
  const his = leo.getByRole('dialog', { name: 'Félicitations pour ta saison\u00a0!' });
  await expect(his).toContainText('Tu termines à la 2e place sur 2.');
  await expect(his).toContainText('Tes lauriers en or deviennent 114 pièces');
  await his.getByRole('button', { name: "C'est parti\u00a0!" }).click();
  await expect(his).toBeHidden();

  await expect(cami.getByText(/^SAISON D'HIVER 2026 · JUSQU'AU 20 MARS$/)).toBeVisible();
  await expect.poll(() => board(cami)).toEqual(['1 Cami (toi) 100', '1 Inès 100', '1 Léo 100']);
  expect(await laurels(cami, orgId)).toEqual([100, 0]);
  expect(await laurels(leo, orgId)).toEqual([100, 0]);
  // The pronos won start again with the winter; all time keeps the autumn's.
  await metric.getByRole('button', { name: 'PRONOS GAGNÉS' }).click();
  await period.getByRole('button', { name: 'SAISON' }).click();
  await expect
    .poll(() => board(cami))
    .toEqual(['1 Cami (toi) 0 prono', '1 Inès 0 prono', '1 Léo 0 prono']);
  await period.getByRole('button', { name: 'DEPUIS TOUJOURS' }).click();
  await expect
    .poll(() => board(cami))
    .toEqual(['1 Cami (toi) 1 prono', '1 Léo 1 prono', '3 Inès 0 prono']);
  // The autumn's gold laurels stay engraved on the trophies of those who played, on their card.
  await cami.goto(`/o/${orgId}/profil`);
  await expect(cami.getByText('AUTOMNE 2026 · 134 LAURIERS EN OR · 1E')).toBeAttached();
  await leo.goto(`/o/${orgId}/profil`);
  await expect(leo.getByText('AUTOMNE 2026 · 114 LAURIERS EN OR · 2E')).toBeAttached();
  // Seen once: the news does not come back.
  await expect(cami.getByRole('dialog')).toHaveCount(0);

  // Inès did not play: no ball, her laurels became coins all the same.
  await ines.goto(`/o/${orgId}`);
  const hers = ines.getByRole('dialog', { name: "La saison d'automne est terminée" });
  await expect(hers).toContainText('Pas de boule cette fois');
  await expect(hers).toContainText('Tes lauriers en or deviennent 100 pièces');
  await hers.getByRole('link', { name: 'Voir la collection' }).click();
  await expect(ines.getByRole('heading', { name: 'La collection' })).toBeVisible();
  await expect(ines.getByRole('dialog')).toHaveCount(0);
});
