// The news of a season's end, shown once, at the first opening after the closure (or straight
// away when it happens while the app is open): the ball engraved with the member's gold laurels
// and their rank, when they played in the season; those gold laurels turned into as many coins;
// and everyone starting the next season from the starting balance.
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { formatNumber } from '../../i18n';
import { Button, ButtonLink, Coins, Kicker, Laurel } from '../../ui/components';
import { CrystalBall } from '../../ui/CrystalBall';
import { TrophyBall } from '../../ui/TrophyBall';
import type { Variant } from '../../vendor/crystal-ball/crystal-ball.js';
import { useSeasonCoins, useSeasonCoinsSeen } from './api';
import styles from './coins.module.css';

type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

const NEXT: Record<SeasonName, SeasonName> = {
  spring: 'summer',
  summer: 'autumn',
  autumn: 'winter',
  winter: 'spring',
};

export function SeasonEndDialog({
  orgId,
  startingBalance,
}: {
  orgId: string;
  startingBalance: number;
}) {
  const { t } = useTranslation('coins');
  const { pathname } = useLocation();
  const season = useSeasonCoins(orgId);
  const seen = useSeasonCoinsSeen(orgId);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const news = season.data;

  useEffect(() => {
    if (news && !dialog.current?.open) dialog.current?.showModal();
  }, [news]);

  if (!news) return null;
  // Escape, the button or the link to the collection: the news has been seen.
  const dismiss = () => {
    if (!seen.isPending) seen.mutate(news.season);
  };
  const close = () => dialog.current?.close();
  const name = news.season.name;
  const of = t(`season.of.${name}`);
  const { trophy } = news;

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={dismiss}>
      <div className={styles.trophy} aria-hidden="true">
        {trophy ? (
          <TrophyBall variant={name as Variant} score={news.gold} rank={trophy.rank} size={64} />
        ) : (
          <CrystalBall size={64} loops={1} />
        )}
      </div>
      <Kicker tone="indigo">
        {t('season.kicker', { season: t(`season.names.${name}`), year: news.season.year })}
      </Kicker>
      <h2 id={titleId} className={styles.title}>
        {trophy ? t('season.played') : t('season.watched', { of })}
      </h2>
      {trophy ? (
        <p className={styles.text}>
          {t('season.engraved', { of, count: news.gold, gold: formatNumber(news.gold) })}{' '}
          {t('season.rank', {
            count: trophy.rank,
            ordinal: true,
            players: formatNumber(trophy.players),
          })}
        </p>
      ) : (
        <p className={styles.text}>{t('season.noBall')}</p>
      )}
      <div className={styles.converted}>
        <p className={styles.amount}>
          <span>+</span>
          <Coins value={news.amount} size={32} />
        </p>
        <p className={styles.text}>
          {t('season.coins', { count: news.amount, amount: formatNumber(news.amount) })}
        </p>
      </div>
      <p className={styles.reset}>
        <span aria-hidden="true">
          <Laurel size={16} />
        </span>
        <span>
          {t('season.reset', {
            starts: t(`season.starts.${NEXT[name]}`),
            balance: formatNumber(startingBalance),
          })}
        </span>
      </p>
      <div className={styles.actions}>
        <ButtonLink to={`/o/${orgId}/collection`} state={{ from: pathname }} onClick={close}>
          {trophy ? t('season.collection') : t('spend')}
        </ButtonLink>
        <Button variant="secondary" onClick={close}>
          {t('season.go')}
        </Button>
      </div>
    </dialog>
  );
}
