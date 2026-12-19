// US8: push notifications offered after a bet, then the switches of the profile; and in the app,
// the bubbles of the menus that lead to a notification. The device's push side is a stand-in:
// Playwright's Chromium cannot subscribe to a real push service, and the development server has
// no service worker.
import { expect, test, type Page } from '@playwright/test';

import {
  backOnSibylle,
  call,
  createNewsroom,
  dispatchNotifications,
  emailOf,
  invitationPath,
  joinWith,
  keycloakLinkInMail,
  mailIn,
  newPerson,
  notes,
  orgIdOf,
  publishProno,
  resetClock,
  sibylle,
} from './helpers';

test.beforeEach(resetClock);
test.afterEach(resetClock);

/** A device that accepts push: permission, subscription (kept for the tab) and server key. */
async function pushCapableDevice(page: Page): Promise<void> {
  await page.route('**/api/push/vapid-public-key', (route) =>
    route.fulfill({ json: { key: 'BP_-AQID' } }),
  );
  await page.addInitScript(() => {
    const KEY = 'e2e.push';
    const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${Math.random().toString(36).slice(2)}`;
    const subscription = () => {
      const stored = sessionStorage.getItem(KEY);
      if (!stored) return null;
      return {
        endpoint: stored,
        toJSON: () => ({ endpoint: stored, keys: { p256dh: 'cle-publique', auth: 'secret' } }),
        unsubscribe: async () => {
          sessionStorage.removeItem(KEY);
          return true;
        },
      };
    };
    const pushManager = {
      getSubscription: async () => subscription(),
      subscribe: async () => {
        sessionStorage.setItem(KEY, sessionStorage.getItem(KEY) ?? endpoint);
        return subscription();
      },
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: async () => ({ pushManager }) },
    });
    Object.defineProperty(Notification, 'permission', {
      configurable: true,
      get: () => (sessionStorage.getItem(KEY) ? 'granted' : 'default'),
    });
    Notification.requestPermission = async () => 'granted';
  });
}

async function bet(page: Page, orgId: string, pronoId: string): Promise<void> {
  await page.goto(`/o/${orgId}/pronos/${pronoId}`);
  await page.getByRole('button', { name: /Nice/ }).click();
  await page.getByRole('button', { name: /Valider mon prono/ }).click();
  await expect(page.getByText('TON PRONO', { exact: true })).toBeVisible();
}

/** The app opened from its icon, once installed from Chrome on a phone (or on a computer). */
async function installedApp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      const list = matchMedia(query);
      if (query.includes('display-mode: standalone'))
        Object.defineProperty(list, 'matches', { value: true });
      return list;
    };
  });
}

test('the installed app offers push when it opens, once per device', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const lea = await newPerson(browser, testInfo, 'Léa');
  await createNewsroom(lea, 'Antibes Matin', 'Léa');
  const une = lea.getByRole('heading', { name: 'La une de Antibes Matin' });
  const offer = lea.getByRole('dialog', { name: 'Activer les notifications ?' });
  const answered = () => lea.evaluate(() => localStorage.getItem('sibylle.push-dialog.done'));
  // In a browser's tab: no pop-up.
  await expect(offer).toBeHidden();

  // Opened from its icon: the pop-up; « Plus tard » sets it aside on this device.
  await installedApp(lea);
  await pushCapableDevice(lea);
  await lea.reload();
  await expect(offer).toBeVisible();
  await expect(offer).toContainText('APPLI INSTALLÉE');
  await offer.getByRole('button', { name: 'Plus tard' }).click();
  await expect(offer).toBeHidden();
  expect(await answered()).toBe('1');
  await lea.reload();
  await expect(une).toBeVisible();
  await expect(offer).toBeHidden();

  // As on a new device: « Activer les notifications » asks the browser, then sends this device
  // to the server, and the pop-up is done.
  await lea.evaluate(() => localStorage.removeItem('sibylle.push-dialog.done'));
  await lea.reload();
  const subscribed = lea.waitForResponse(
    (r) => r.url().endsWith('/api/me/push-subscriptions') && r.request().method() === 'POST',
  );
  await offer.getByRole('button', { name: 'Activer les notifications' }).click();
  expect((await subscribed).status()).toBe(201);
  await expect(offer).toBeHidden();
  await expect(lea.getByText('Notifications activées sur cet appareil.')).toBeVisible();
  expect(await answered()).toBe('1');
  await lea.reload();
  await expect(une).toBeVisible();
  await expect(offer).toBeHidden();
});

test('push offered after a bet, then set kind by kind in the settings', async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const first = await publishProno(ines, orgId, { question: 'Nice ou Monaco samedi ?' });
  const second = await publishProno(ines, orgId, { question: 'Nice ou Lyon dimanche ?' });
  const cami = await newPerson(browser, testInfo, 'Camille', await invitationPath(ines));
  await joinWith(cami, 'Cami');
  await expect(cami.getByRole('heading', { name: /^La une de / })).toBeVisible();
  await pushCapableDevice(cami);

  // After her bet, the offer; « Plus tard » sets it aside, also for the next bets.
  await bet(cami, orgId, first.id);
  const offer = cami.getByRole('region', { name: 'SOIS PRÉVENU·E' });
  await expect(offer).toContainText('Reçois le résultat de ce prono');
  await offer.getByRole('button', { name: 'Plus tard' }).click();
  await expect(offer).toBeHidden();
  await bet(cami, orgId, second.id);
  await expect(offer).toBeHidden();

  // In her settings: this device, then the switches, two per kind.
  await cami.goto('/compte#notifications');
  const settings = cami.getByRole('region', { name: 'NOTIFICATIONS' });
  await expect(settings).toContainText('ne sont pas activées sur cet appareil');
  const subscribed = cami.waitForResponse(
    (r) => r.url().endsWith('/api/me/push-subscriptions') && r.request().method() === 'POST',
  );
  await settings.getByRole('button', { name: 'Activer sur cet appareil' }).click();
  const answer = await subscribed;
  expect(answer.status()).toBe(201);
  expect(answer.request().postDataJSON()).toMatchObject({
    endpoint: expect.stringContaining('https://fcm.googleapis.com/fcm/send/e2e-'),
    keys: { p256dh: 'cle-publique', auth: 'secret' },
  });
  await expect(settings).toContainText('Les notifications push arrivent sur cet appareil.');

  // Her address is not confirmed yet: the e-mail switches wait, the push ones work at once.
  await expect(settings.getByRole('switch', { name: 'Nouveau prono par e-mail' })).toBeDisabled();
  const newsByPush = settings.getByRole('switch', { name: 'Nouveau prono par push' });
  await expect(newsByPush).toHaveAttribute('aria-checked', 'true');
  await newsByPush.click();
  await expect(newsByPush).toHaveAttribute('aria-checked', 'false');
  await cami.reload();
  await expect(newsByPush).toHaveAttribute('aria-checked', 'false');
  await expect(settings.getByRole('switch', { name: 'Résultats par push' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  // The Wordle reminder at 18:00 and the new briefs wait for her to turn them on.
  await expect(settings.getByRole('switch', { name: 'Rappel du Wordle par push' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(settings.getByRole('switch', { name: 'Nouvelle brève par push' })).toHaveAttribute(
    'aria-checked',
    'false',
  );

  // Off on this device: the server forgets it.
  const forgotten = cami.waitForResponse(
    (r) => r.url().includes('/api/me/push-subscriptions/') && r.request().method() === 'DELETE',
  );
  await settings.getByRole('button', { name: 'Couper sur cet appareil' }).click();
  expect((await forgotten).status()).toBe(204);
  await expect(settings).toContainText('ne sont pas activées sur cet appareil');
});

// US2 of specs/002-keycloak-auth: Keycloak sends the address check at sign-up and again from the
// settings; its link confirms the address and opens the notification e-mails. Then the first
// one: the Wordle reminder at 18:00 (card #92), once she turns it on.
test("the address check of Keycloak's e-mail opens the notification e-mails", async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const SUBJECT = 'Confirme ton adresse pour Sibylle';
  const cami = await newPerson(browser, testInfo, 'Camille');
  const email = emailOf(cami);
  await keycloakLinkInMail(email, SUBJECT);

  await cami.goto('/compte#notifications');
  const settings = cami.getByRole('region', { name: 'NOTIFICATIONS' });
  await expect(settings).toContainText("Ton adresse n'est pas encore confirmée");
  await expect(settings.getByRole('switch', { name: 'Résultats par e-mail' })).toBeDisabled();
  await settings.getByRole('button', { name: "Renvoyer l'e-mail de confirmation" }).click();
  await expect(notes(cami)).toContainText("L'e-mail de confirmation vient de partir.");
  const link = await keycloakLinkInMail(email, SUBJECT, 2);

  // Followed in the same browser, the link confirms the address and leads back to the settings.
  await cami.goto(link);
  await cami.getByRole('link', { name: 'Continuer' }).click();
  await expect(cami.getByRole('heading', { name: 'Compte à jour' })).toBeVisible();
  await cami.getByRole('link', { name: 'Retour à Sibylle' }).click();
  await backOnSibylle(cami, testInfo);
  await expect(cami).toHaveURL(/\/compte$/);
  await expect(settings.getByRole('switch', { name: 'Résultats par e-mail' })).toBeEnabled();
  await expect(settings).not.toContainText('pas encore confirmée');
  await expect(
    settings.getByRole('button', { name: "Renvoyer l'e-mail de confirmation" }),
  ).toBeHidden();
  expect((await call(cami, 'GET', '/me')).body.email_verified).toBe(true);

  // Landed here without a newsroom, the way home is still there.
  await cami.getByRole('link', { name: "Retour à l'accueil" }).click();
  await expect(cami.getByRole('heading', { name: 'Bienvenue sur Sibylle' })).toBeVisible();

  // In her newsroom, the Wordle reminder by e-mail, off until she turns it on.
  await createNewsroom(cami, 'Gazette du soir', 'Cami');
  const orgId = orgIdOf(cami);
  await cami.goto('/compte#notifications');
  const wordle = settings.getByRole('switch', { name: 'Rappel du Wordle par e-mail' });
  await expect(wordle).toHaveAttribute('aria-checked', 'false');
  const saved = cami.waitForResponse(
    (r) => r.url().endsWith('/api/me/notification-prefs') && r.request().method() === 'PUT',
  );
  await wordle.click();
  expect((await saved).status()).toBe(200);
  await expect(wordle).toHaveAttribute('aria-checked', 'true');

  // 18:30 in Paris today (19:30 in summer), her Wordle not played: the worker sends it.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  sibylle('clock', 'set', `${today}T18:30:00+01:00`);
  expect(sibylle('jobs', 'run', 'wordle_reminders')).toMatch(/^wordle_reminders: [1-9]/);
  dispatchNotifications();
  const mail = await mailIn(email, 'Gazette du soir · Wordle');
  expect(mail).toContain("Tu n'as pas encore joué au Wordle du jour : le mot change à minuit.");
  expect(mail).toContain(`/o/${orgId}/jeux/wordle`);
});

test('bubbles lead to a new prono without a reload, and go once it is opened', async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const cami = await newPerson(browser, testInfo, 'Camille', await invitationPath(ines));
  await joinWith(cami, 'Cami');
  await expect(cami.getByRole('heading', { name: /^La une de / })).toBeVisible();
  // « Articles », in the tab bar or in the navigation: no count yet, and no tab of their own.
  const pronos = cami
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: /^(LES )?ARTICLES(,|$)/ });
  await expect(pronos).toHaveAccessibleName(/^(LES )?ARTICLES$/);
  await expect(cami.getByRole('link', { name: /notification/i })).toHaveCount(0);

  // Inès publishes: Cami's « Articles » counts it at once.
  await publishProno(ines, orgId, { question: 'Nice ou Monaco samedi ?' });
  await expect(pronos).toHaveAccessibleName(/^(LES )?ARTICLES, 1 notification non lue$/);

  // The bubbles lead to the filter, then to the prono.
  await pronos.click();
  await expect(cami.getByRole('button', { name: 'OUVERTS, 1 notification non lue' })).toBeVisible();
  const item = cami.getByRole('link', { name: /Nice ou Monaco samedi/ });
  await expect(item).toHaveAccessibleName(/1 notification non lue/);
  await item.click();
  await expect(cami.getByRole('heading', { name: 'Nice ou Monaco samedi' })).toBeVisible();

  // Opened: its bubbles go, here and back in the list.
  await expect(pronos).toHaveAccessibleName(/^(LES )?ARTICLES$/);
  await cami.goBack();
  await expect(cami.getByRole('button', { name: 'OUVERTS', exact: true })).toBeVisible();
  await expect(item).not.toHaveAccessibleName(/non lue/);
});

test("a newsroom's bubble leads down to its prono, and goes once it is opened", async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const ines = await newPerson(browser, testInfo, 'Inès');
  await createNewsroom(ines, 'Sophia Office', 'Inès');
  const orgId = orgIdOf(ines);
  const cami = await newPerson(browser, testInfo, 'Camille', await invitationPath(ines));
  await joinWith(cami, 'Cami');
  await expect(cami.getByRole('heading', { name: 'La une de Sophia Office' })).toBeVisible();
  // Then a newsroom of her own, where she is when Inès publishes.
  await cami.goto('/bienvenue');
  await createNewsroom(cami, 'Antibes Matin', 'Cami');
  // The newsroom's card is in the navigation on a computer, on la une on a phone.
  const card = (title: string) =>
    cami.getByRole('button', { name: new RegExp(`^${title}.*Changer de rédaction$`) }).filter({
      visible: true,
    });
  const menu = cami.getByRole('list', { name: 'Mes rédactions' });
  const nav = cami.getByRole('navigation', { name: 'Navigation principale' });
  const pronos = nav.getByRole('link', { name: /^(LES )?ARTICLES(,|$)/ });
  await expect(card('Antibes Matin')).not.toHaveAccessibleName(/notification/);

  // Inès publishes: Cami's card counts it at once, and its menu says in which newsroom.
  await publishProno(ines, orgId, { question: 'Nice ou Monaco samedi ?' });
  await expect(card('Antibes Matin')).toHaveAccessibleName(
    /1 notification dans tes autres rédactions/,
  );
  await card('Antibes Matin').click();
  await expect(menu.getByRole('link', { name: 'Antibes Matin', exact: true })).toBeVisible();
  await menu.getByRole('link', { name: 'Sophia Office, 1 notification', exact: true }).click();

  // There, « Articles », then its filter, then the prono.
  await expect(cami.getByRole('heading', { name: 'La une de Sophia Office' })).toBeVisible();
  await expect(pronos).toHaveAccessibleName(/^(LES )?ARTICLES, 1 notification non lue$/);
  await pronos.click();
  await cami.getByRole('button', { name: 'OUVERTS, 1 notification non lue' }).click();
  const item = cami.getByRole('link', { name: /Nice ou Monaco samedi/ });
  await expect(item).toHaveAccessibleName(/1 notification non lue/);
  await item.click();
  await expect(cami.getByRole('heading', { name: 'Nice ou Monaco samedi' })).toBeVisible();
  await expect(pronos).toHaveAccessibleName(/^(LES )?ARTICLES$/);

  // Opened: the newsroom's bubble goes too, in its menu and seen from the other newsroom.
  await nav.getByRole('link', { name: 'LA UNE', exact: true }).click();
  // La une's own header, before its card opens the menu: the prono's header, going, takes an
  // open menu with it.
  await expect(cami.getByRole('heading', { name: 'La une de Sophia Office' })).toBeVisible();
  await card('Sophia Office').click();
  await expect(menu.getByRole('link', { name: 'Sophia Office', exact: true })).toBeVisible();
  await menu.getByRole('link', { name: 'Antibes Matin', exact: true }).click();
  await expect(cami.getByRole('heading', { name: 'La une de Antibes Matin' })).toBeVisible();
  await expect(card('Antibes Matin')).not.toHaveAccessibleName(/notification/);
});
