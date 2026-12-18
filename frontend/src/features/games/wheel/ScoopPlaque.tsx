// A gold plaque of la roue de la fortune's Scoop: « Scoop n°3 » and its day, engraved. On the
// wheel's page, among the objects of the collection and of the press card, and in its showcase.
import { useTranslation } from 'react-i18next';

import { formatDate } from '../../../i18n';
import styles from './wheel.module.css';

export type Plaque = { number: number; day: string };

export function ScoopPlaque({ plaque, small }: { plaque: Plaque; small?: boolean }) {
  const { t } = useTranslation('games');
  const day = formatDate(`${plaque.day}T12:00:00Z`, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return (
    <span
      className={small ? `${styles.plaque} ${styles.plaqueSmall}` : styles.plaque}
      role="img"
      aria-label={t('wheel.plaqueLabel', { number: plaque.number, day })}
    >
      <span className={styles.plaqueTitle} aria-hidden="true">
        {t('wheel.plaque', { number: plaque.number })}
      </span>
      <span className={styles.plaqueDay} aria-hidden="true">
        {day}
      </span>
    </span>
  );
}

/** A member's plaques, side by side. */
export function ScoopPlaques({ plaques }: { plaques: readonly Plaque[] }) {
  return (
    <div className={styles.plaques}>
      {plaques.map((plaque) => (
        <ScoopPlaque key={plaque.number} plaque={plaque} />
      ))}
    </div>
  );
}
