// The notification switches of the settings: each kind by push and by e-mail, as the server
// says. The Wordle reminder at 18:00 comes last and stays off until the member turns it on.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/i18n';
import type { NotificationPref } from '../../src/features/notifications/api';
import { KINDS } from '../../src/features/notifications/api';
import { NotificationPrefs } from '../../src/features/notifications/NotificationPrefs';

const setPref = vi.fn();
const prefs: { current: NotificationPref[] } = { current: [] };
vi.mock('../../src/features/notifications/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/features/notifications/api')>()),
  useNotificationPrefs: () => ({ data: prefs.current }),
  useSetNotificationPref: () => ({ mutate: setPref }),
}));
vi.mock('../../src/features/notifications/usePush', () => ({
  usePush: () => ({ status: 'on', busy: false, enable: vi.fn(), disable: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  setPref.mockReset();
});

/** What a new account gets from the server: every switch on, but the Wordle reminder's and the
 *  new briefs'. */
const defaults: NotificationPref[] = KINDS.flatMap((type) =>
  (['push', 'email'] as const).map((channel) => ({
    type,
    channel,
    enabled: type !== 'wordle_reminder' && type !== 'new_brief',
  })),
);

function show(current = defaults) {
  prefs.current = current;
  render(
    <MemoryRouter initialEntries={['/compte']}>
      <NotificationPrefs emailVerified />
    </MemoryRouter>,
  );
  return screen.getByRole('region', { name: 'NOTIFICATIONS' });
}

describe('NotificationPrefs', () => {
  it('ends with the Wordle reminder at 18:00, off until turned on', () => {
    const settings = show();
    const rows = within(settings).getAllByRole('row');
    const last = rows[rows.length - 1];
    expect(last).toHaveTextContent(
      "Rappel du WordleÀ 18 h, si tu n'as pas encore fait le Wordle du jour.",
    );
    for (const channel of ['push', 'e-mail']) {
      expect(
        within(settings).getByRole('switch', { name: `Rappel du Wordle par ${channel}` }),
      ).toHaveAttribute('aria-checked', 'false');
    }
    expect(
      within(settings).getByRole('switch', { name: 'Nouveau prono par push' }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('offers the new briefs after the new pronos, off until turned on', () => {
    const settings = show();
    const rows = within(settings).getAllByRole('row');
    // The head, « Nouveau prono », then « Nouvelle brève ».
    expect(rows[2]).toHaveTextContent('Nouvelle brèveUne brève est publiée dans ta rédaction.');
    for (const channel of ['push', 'e-mail']) {
      expect(
        within(settings).getByRole('switch', { name: `Nouvelle brève par ${channel}` }),
      ).toHaveAttribute('aria-checked', 'false');
    }
    fireEvent.click(within(settings).getByRole('switch', { name: 'Nouvelle brève par e-mail' }));
    expect(setPref).toHaveBeenCalledWith({ type: 'new_brief', channel: 'email', enabled: true });
  });

  it('turns it on, one channel at a time', () => {
    const settings = show();
    fireEvent.click(within(settings).getByRole('switch', { name: 'Rappel du Wordle par push' }));
    expect(setPref).toHaveBeenCalledWith({
      type: 'wordle_reminder',
      channel: 'push',
      enabled: true,
    });
  });

  it('shows it on once the server says so', () => {
    const settings = show(
      defaults.map((pref) =>
        pref.type === 'wordle_reminder' && pref.channel === 'email'
          ? { ...pref, enabled: true }
          : pref,
      ),
    );
    expect(
      within(settings).getByRole('switch', { name: 'Rappel du Wordle par e-mail' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(
      within(settings).getByRole('switch', { name: 'Rappel du Wordle par push' }),
    ).toHaveAttribute('aria-checked', 'false');
  });
});
