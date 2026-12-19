// The people a prono of type « QUI ? » bets on: the members of the newsroom its author ticks, and
// nobody else. They are grouped by role (the editor, the journalists, the readers), each group
// ticked or cleared at once, and a search narrows a large newsroom. Once someone bet, the people
// no longer change: the form shows them, greyed.
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '../../ui/components';
import { PixelImage } from '../../ui/PixelImage';
import { useMembers, type Role } from '../admin/api';
import type { PronoDetail } from './api';
import styles from './pronos.module.css';

const ROLES: Role[] = ['editor', 'journalist', 'reader'];
// From this many members on, a search narrows the list.
const SEARCH_FROM = 10;

/** A pseudo as the search compares it: without case or accents. */
const folded = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

type Person = { id: string; pseudo: string; avatar: PronoDetail['created_by']['avatar'] };

function PersonChip({
  person,
  pressed,
  onClick,
  disabled,
}: {
  person: Person;
  pressed: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`${styles.filter} ${styles.personChip}`}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
    >
      <PixelImage image={person.avatar} size={20} />
      {person.pseudo}
      {pressed && <Icon name="check" size={12} />}
    </button>
  );
}

export function MemberPicker({
  orgId,
  value,
  onChange,
  error,
}: {
  orgId: string;
  /** The members ticked, in the order of the list. */
  value: string[];
  onChange: (memberIds: string[]) => void;
  error?: string;
}) {
  const { t } = useTranslation('pronos');
  const members = useMembers(orgId);
  const [search, setSearch] = useState('');
  const searchId = useId();
  const hintId = useId();
  if (!members.data) return <p role="status">{t('common:shell.loading')}</p>;

  // The editor first, then the journalists and the readers, each in the order of their pseudos.
  const everyone = [...members.data].sort(
    (a, b) =>
      ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.pseudo.localeCompare(b.pseudo, 'fr'),
  );
  const ticked = new Set(value);
  // The answers keep the order of the list, whatever the order of the ticks.
  const pick = (ids: Set<string>) =>
    onChange(everyone.filter((member) => ids.has(member.id)).map((member) => member.id));
  const toggle = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    pick(next);
  };
  const query = folded(search.trim());
  const shown = query
    ? everyone.filter((member) => folded(member.pseudo).includes(query))
    : everyone;

  return (
    <fieldset className={styles.fieldset} aria-describedby={hintId}>
      <legend>{t('create.people', { count: value.length })}</legend>
      <p id={hintId} className={styles.meta}>
        {t('create.peopleHint')}
      </p>
      {everyone.length >= SEARCH_FROM && (
        <div className={styles.peopleSearch}>
          <label htmlFor={searchId} className="visually-hidden">
            {t('create.peopleSearch')}
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            placeholder={t('create.peopleSearch')}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      )}
      {ROLES.map((role) => {
        const group = shown.filter((member) => member.role === role);
        if (!group.length) return null;
        const all = group.every((member) => ticked.has(member.id));
        const toggleGroup = () => {
          const next = new Set(ticked);
          for (const member of group) {
            if (all) next.delete(member.id);
            else next.add(member.id);
          }
          pick(next);
        };
        return (
          <div
            key={role}
            className={styles.peopleGroup}
            role="group"
            aria-label={t(`create.roles.${role}`)}
          >
            <div className={styles.peopleGroupHead}>
              <span className={styles.label}>
                {t(`create.roles.${role}`)} · {group.length}
              </span>
              <button type="button" className={styles.peopleAll} onClick={toggleGroup}>
                {t(all ? 'create.peopleNone' : 'create.peopleAll')}
              </button>
            </div>
            <div className={styles.filters}>
              {group.map((member) => (
                <PersonChip
                  key={member.id}
                  person={member}
                  pressed={ticked.has(member.id)}
                  onClick={() => toggle(member.id)}
                />
              ))}
            </div>
          </div>
        );
      })}
      {query && !shown.length && <p className={styles.meta}>{t('create.peopleNoMatch')}</p>}
      {error && (
        <span role="alert" className={styles.alert}>
          {error}
        </span>
      )}
    </fieldset>
  );
}

/** The people of a prono once someone bet on it: they stay, greyed, with why. */
export function LockedPeople({ prono, hint }: { prono: PronoDetail; hint: ReactNode }) {
  const { t } = useTranslation('pronos');
  const people = prono.options.flatMap((option) => (option.member ? [option.member] : []));
  return (
    <fieldset className={styles.fieldset} disabled>
      <legend>{t('create.people', { count: people.length })}</legend>
      <div className={styles.filters}>
        {people.map((person) => (
          <PersonChip key={person.id} person={person} pressed disabled />
        ))}
      </div>
      {hint}
    </fieldset>
  );
}
