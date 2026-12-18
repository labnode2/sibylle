// On the dev server only, above the wheel's chances: what every spin gives, to try each prize and
// the chest's animation without waiting for luck; « Au hasard » gives chance back. The server keeps
// the choice (in development only) for every member, until chance again. Production builds leave
// it out.
import { useTranslation } from 'react-i18next';

import {
  useWheelForce,
  type WheelOutcome,
  type WheelPrize,
  type WheelSlice,
  type WheelStatus,
} from '../api';
import styles from './devForce.module.css';

export function DevForce({ orgId, status }: { orgId: string; status: WheelStatus }) {
  const { t } = useTranslation('games');
  const { force, choose } = useWheelForce(orgId);
  // Nothing when the server is not in development.
  if (!force.data) return null;
  const slices = status.sectors
    .map((sector) => sector.slice)
    .filter((slice): slice is Exclude<WheelSlice, 'chest'> => slice !== 'chest');
  const prizes: WheelPrize[] = status.chest.map((entry) => entry.prize);
  const name = (outcome: WheelOutcome) => {
    const [slice, prize] = outcome.split(':');
    return prize
      ? t('wheel.dev.chest', { prize: t(`wheel.prize.${prize as WheelPrize}`) })
      : t(`wheel.slice.${slice as WheelSlice}`);
  };
  const outcomes: WheelOutcome[] = [
    ...new Set(slices),
    ...prizes.map((prize) => `chest:${prize}` as const),
  ];
  return (
    <label className={styles.devForce}>
      <span className={styles.tag}>{t('wheel.dev.label')}</span>
      <select
        value={force.data.outcome ?? ''}
        disabled={choose.isPending}
        onChange={(event) => choose.mutate((event.target.value || null) as WheelOutcome | null)}
      >
        <option value="">{t('wheel.dev.random')}</option>
        {outcomes.map((outcome) => (
          <option key={outcome} value={outcome}>
            {name(outcome)}
          </option>
        ))}
      </select>
    </label>
  );
}
