// What a prize of la roue de la fortune is, in a popup opened from its card under the wheel (or
// from the chest's): its picture, its name, what it gives in detail, its chance on a spin (and in
// the chest), how many times the newsroom's spins drew it and how many of those were the
// member's, and for the Scoop who holds the paparazzi flash now. Escape closes it too.
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { formatNumber } from '../../../i18n';
import { Button, Kicker } from '../../../ui/components';
import { useOrg } from '../../orgs/api';
import type { WheelStatus } from '../api';
import { ChestArt, PrizeArt } from './PrizeArt';
import type { PrizeArtKey } from './prizeArt';
import styles from './spinResult.module.css';
import info from './prizeInfo.module.css';

export type PrizeInfo = {
  key: PrizeArtKey | 'chest';
  name: string;
  /** Per mille, on a spin. */
  chance: number;
  drawn: number;
  drawnMine: number;
  /** For a prize of the chest: its weight, out of the chest's total. */
  inChest?: { weight: number; total: number };
};

const percent = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export function PrizeInfoDialog({
  orgId,
  prize,
  holder,
  onClose,
}: {
  orgId: string;
  prize: PrizeInfo | null;
  holder: WheelStatus['flash_holder'];
  onClose: () => void;
}) {
  const { t } = useTranslation('games');
  const me = useOrg(orgId).data?.my_membership.id;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (prize && !element.open) element.showModal?.();
    if (!prize && element.open) element.close();
  }, [prize]);

  if (!prize) return null;
  const times = (count: number) => t('wheel.info.times', { count, formatted: formatNumber(count) });
  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <div className={styles.art} aria-hidden="true">
        {prize.key === 'chest' ? <ChestArt width={96} /> : <PrizeArt art={prize.key} size={96} />}
      </div>
      <Kicker tone="indigo">
        {t(prize.inChest ? 'wheel.info.kickerChest' : 'wheel.info.kicker')}
      </Kicker>
      <h2 id={titleId} className={styles.title}>
        {prize.name}
      </h2>
      <p className={info.about}>{t(`wheel.about.${prize.key}`)}</p>
      <dl className={info.facts}>
        <div>
          <dt>{t('wheel.info.chance')}</dt>
          <dd>{`${percent.format(prize.chance / 10)}\u00a0%`}</dd>
        </div>
        {prize.inChest && (
          <div>
            <dt>{t('wheel.info.inChest')}</dt>
            <dd>
              {t('wheel.info.outOf', { weight: prize.inChest.weight, total: prize.inChest.total })}
            </dd>
          </div>
        )}
        <div>
          <dt>{t('wheel.info.drawn')}</dt>
          <dd>{times(prize.drawn)}</dd>
        </div>
        <div>
          <dt>{t('wheel.info.drawnMine')}</dt>
          <dd>{times(prize.drawnMine)}</dd>
        </div>
        {prize.key === 'scoop' && (
          <div>
            <dt>{t('wheel.info.holder')}</dt>
            <dd>
              {!holder
                ? t('wheel.info.nobody')
                : holder.member_id === me
                  ? t('wheel.info.you')
                  : holder.pseudo}
            </dd>
          </div>
        )}
      </dl>
      <div className={styles.actions}>
        <Button onClick={() => dialog.current?.close()}>{t('wheel.popup.close')}</Button>
      </div>
    </dialog>
  );
}
