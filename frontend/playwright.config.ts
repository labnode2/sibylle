import { defineConfig, devices } from '@playwright/test';

// The API runs with the simulated clock; tests move time with `sibylle clock …` and run the
// worker's jobs on demand with `sibylle jobs run …`, so no worker process is started here.
const backend = '../backend';
// The tests get their own ports, so that they never run against a `make dev` left open (its
// real clock, its rate limits): the API on 8001, the interface on 5180. SIBYLLE_API_PORT and
// SIBYLLE_WEB_PORT move them.
const apiPort = process.env.SIBYLLE_API_PORT ?? '8001';
const webPort = process.env.SIBYLLE_WEB_PORT ?? '5180';
const web = `http://localhost:${webPort}`;
// The local Keycloak (`make keycloak`, on 8280); KEYCLOAK_URL moves it, for the API and for the
// tests' helpers alike.
const keycloak = process.env.KEYCLOAK_URL ?? 'http://localhost:8280';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: web,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
    // The Christmas snow (card #105) falls in December and January only, the New Year's
    // fireworks show from 1 to 15 January: every browser of the journeys starts with
    // both turned off (« Neige de Noël », « Feux d'artifice du Nouvel An »), so that they run the
    // same all year, without their work on each open page slowing them down. snow.spec and
    // fireworks.spec turn them back on.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: web,
          localStorage: [
            { name: 'sibylle.snow', value: 'off' },
            { name: 'sibylle.fireworks', value: 'off' },
          ],
        },
      ],
    },
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: [
    {
      command: `uv run --directory ${backend} uvicorn sibylle.main:create_app --factory --port ${apiPort}`,
      url: `http://localhost:${apiPort}/api/health`,
      // Sign-in goes through the local Keycloak (`make keycloak`) and its client for these tests,
      // whose back-channel logout reaches this API's port (keycloak/dev-realm.json).
      env: {
        SIBYLLE_CLOCK: 'fake',
        ENVIRONMENT: 'test',
        PUBLIC_ORIGIN: web,
        OIDC_ISSUER: `${keycloak}/realms/sibylle`,
        KEYCLOAK_INTERNAL_URL: '',
        OIDC_CLIENT_ID: 'sibylle-e2e',
        OIDC_CLIENT_SECRET: 'sibylle-e2e-secret',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `npm run dev -- --port ${webPort} --strictPort`,
      url: web,
      env: { SIBYLLE_API_PORT: apiPort },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
