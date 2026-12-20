// A bet whose season closed before its result: its laurels no longer move, what it brings (its
// gain, its stake given back by a cancellation) comes in coins. The mark says so beside the bet,
// and its « ? » explains the whole story: the trophy, the new season, the coins.
import { useTranslation } from 'react-i18next';

import { Coins, Tip } from '../../ui/components';
import styles from './pronos.module.css';

export function InCoins({ settled }: { settled: boolean }) {
  const { t } = useTranslation('pronos');
  return (
    <span className={styles.inCoins}>
      <Coins size={32} />
      <span>{settled ? t('inCoins.settled') : t('inCoins.pending')}</span>
      <Tip
        label={t('inCoins.helpLabel')}
        tip={settled ? t('inCoins.helpSettled') : t('inCoins.helpPending')}
        align="start"
      >
        <span className="tip-mark" aria-hidden="true">
          ?
        </span>
      </Tip>
    </span>
  );
}
