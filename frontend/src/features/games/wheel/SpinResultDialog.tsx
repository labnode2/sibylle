// What a spin of la roue de la fortune gave, in a small popup once the wheel (or the chest) has
// stopped: the prize's pixel art, its name and a line on what it does, then « Tourner encore »
// while spins are left, and « Fermer ». Escape closes it too.
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { formatNumber } from '../../../i18n';
import { Button, Kicker } from '../../../ui/components';
import type { WheelSpin } from '../api';
import { PrizeArt } from './PrizeArt';
import styles from './spinResult.module.css';

/** The words of a spin: its headline and the line under it. */
export function useOutcome() {
  const { t } = useTranslation('games');
  return (result: WheelSpin) => {
    const { reward } = result;
    if (result.prize === 'scoop') {
      return {
        title: t('wheel.outcome.scoop'),
        detail: t('wheel.detail.scoop', {
          number: reward.scoop?.number,
          coins: formatNumber(reward.coins),
          count: reward.round_spins,
        }),
      };
    }
    const key = result.prize ?? result.slice;
    return {
      title: t(`wheel.outcome.${key}`),
      detail: reward.fallback
        ? t('wheel.detail.fallback', { coins: reward.coins })
        : t(`wheel.detail.${key}`),
    };
  };
}

export function SpinResultDialog({
  result,
  open,
  onClose,
  onAgain,
}: {
  result: WheelSpin | null;
  open: boolean;
  onClose: () => void;
  /** Spins left: « Tourner encore » closes the popup and spins. */
  onAgain?: () => void;
}) {
  const { t } = useTranslation('games');
  const outcome = useOutcome();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal?.();
    if (!open && element.open) element.close();
  }, [open, result]);

  if (!result) return null;
  const { title, detail } = outcome(result);
  const scoop = result.prize === 'scoop';
  // The chest's prize, or the sector's (the chest itself always has a prize).
  const art = result.prize ?? (result.slice === 'chest' ? null : result.slice);
  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      {art && (
        <div className={styles.art} aria-hidden="true">
          <PrizeArt art={art} size={96} />
        </div>
      )}
      <Kicker tone="indigo">{t(result.prize ? 'wheel.popup.chest' : 'wheel.popup.kicker')}</Kicker>
      <h2 id={titleId} className={scoop ? styles.scoop : styles.title}>
        {title}
      </h2>
      <p className={styles.text}>{detail}</p>
      <div className={styles.actions}>
        {onAgain && (
          <Button
            onClick={() => {
              close();
              onAgain();
            }}
          >
            {t('wheel.popup.again')}
          </Button>
        )}
        <Button variant={onAgain ? 'secondary' : 'primary'} onClick={close}>
          {t('wheel.popup.close')}
        </Button>
      </div>
    </dialog>
  );
}
