// The collection: colours for the pixel editor, avatar frames and animations, bought with coins
// (laurels and score never move), and the deal of the week; then what is never sold: the balls
// engraved at each season played, and the objects, the surprises of the secret codes and the gold
// plaques of la roue de la fortune's Scoop; and the secret codes themselves.
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';

import { ApiError } from '../../api/client';
import { formatDate, formatNumber } from '../../i18n';
import { Button, Card, Chip, Coins, Field, TopBar } from '../../ui/components';
import { toast } from '../../ui/Toaster';
import { TrophyBall } from '../../ui/TrophyBall';
import type { Variant } from '../../vendor/crystal-ball/crystal-ball.js';
import { useFormErrors } from '../forms';
import { ScoopPlaques } from '../games/wheel/ScoopPlaque';
import { useOrg } from '../orgs/api';
import {
  useCatalog,
  useCollectionActions,
  usePressCard,
  type CatalogEntry,
  type PressCard,
} from '../profile/api';
import { useTrophyName } from '../profile/PressCardPage';
import { ItemPreview } from './ItemPreview';
import styles from './collection.module.css';

// What is sold, kind by kind; the balls and the objects come after.
const KINDS = ['color', 'frame', 'animation'] as const;

type Avatar = Parameters<typeof ItemPreview>[0]['avatar'];

/** « −30 % », the usual price struck through, then the deal's; « BON −50 % » for a coupon of la
 *  roue de la fortune, which beats the deal. */
function DealPrice({ entry }: { entry: CatalogEntry }) {
  const { t } = useTranslation('profile');
  return (
    <span className={styles.dealPrice}>
      <Chip variant="stamp">
        {entry.coupon
          ? t('collection.coupon.off', { pct: entry.discount_pct })
          : t('collection.deal.off', { pct: entry.discount_pct })}
      </Chip>
      <s className={styles.was}>
        <span className="visually-hidden">{t('collection.deal.was')} </span>
        {formatNumber(entry.regular_price ?? 0)}
      </s>
    </span>
  );
}

/** « La promo de la semaine »: the object on sale this week, its share off and until when. */
function Deal({ entry, avatar }: { entry: CatalogEntry; avatar: Avatar }) {
  const { t } = useTranslation('profile');
  // The deal ends next Monday at 00:00: it runs until Sunday night.
  const lastDay = formatDate(new Date(new Date(entry.discount_until!).getTime() - 60_000), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <Card className={styles.deal} aria-labelledby="collection-deal">
      <ItemPreview item={entry.item} avatar={avatar} />
      <div className={styles.dealText}>
        <h2 id="collection-deal" className={styles.dealTitle}>
          {t('collection.deal.title')}
        </h2>
        <p className={styles.name}>{t(`catalog.${entry.item.key}`)}</p>
        <p className={styles.dealLine}>
          <DealPrice entry={entry} />
          <Coins value={entry.price ?? 0} />
        </p>
        <p className={styles.hint}>
          {t('collection.deal.until', { day: lastDay.toUpperCase() })}
          {entry.owned && ` · ${t('collection.owned')}`}
        </p>
      </div>
    </Card>
  );
}

function Item({
  orgId,
  entry,
  coins,
  avatar,
}: {
  orgId: string;
  entry: CatalogEntry;
  coins: number;
  avatar: Avatar;
}) {
  const { t } = useTranslation('profile');
  const { buy } = useCollectionActions(orgId);
  const [confirming, setConfirming] = useState(false);
  const name = t(`catalog.${entry.item.key}`);
  const price = entry.price ?? 0;
  const onSale = entry.discount_pct != null;

  return (
    <li className={`${styles.item} ${onSale ? styles.itemDeal : ''}`} aria-label={name}>
      <ItemPreview item={entry.item} avatar={avatar} />
      <span className={styles.name}>{name}</span>
      {/* The price at the bottom of the tile, level with its neighbours'. */}
      <div className={styles.buy}>
        {onSale && !entry.owned && <DealPrice entry={entry} />}
        {entry.owned ? (
          <Chip variant="ink">{t('collection.owned')}</Chip>
        ) : confirming ? (
          <div className={styles.confirm}>
            <span>{t('collection.confirm', { price: formatNumber(price) })}</span>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {t('collection.no')}
            </Button>
            <Button
              onClick={() =>
                buy.mutate(
                  { itemId: entry.item.id, price },
                  {
                    onSuccess: () => {
                      setConfirming(false);
                      toast.success(t('collection.bought', { name }));
                    },
                  },
                )
              }
              disabled={buy.isPending}
            >
              {t('collection.yes')}
            </Button>
          </div>
        ) : (
          <Button
            variant="secondary"
            onClick={() => setConfirming(true)}
            disabled={price > coins}
            aria-label={
              onSale
                ? t('collection.buyDealLabel', { name, price, regular: entry.regular_price })
                : t('collection.buyLabel', { name, price })
            }
          >
            <Coins value={price} />
          </Button>
        )}
      </div>
    </li>
  );
}

/** « Les boules »: one engraved at each season played, on a plaque of its rank's metal. */
function EngravedBalls({ trophies }: { trophies: PressCard['trophies'] }) {
  const { t } = useTranslation('profile');
  const trophyName = useTrophyName();
  return (
    <Card className={styles.panel} aria-label={t('collection.kinds.ball')}>
      <h2 className={styles.heading}>{t('collection.kinds.ball')}</h2>
      <p className={styles.hint}>
        {trophies.length > 0 ? t('collection.noBall') : t('collection.noBallYet')}
      </p>
      {trophies.length > 0 && (
        <ul className={styles.items}>
          {trophies.map((trophy) => (
            <li key={trophy.id} className={styles.item} aria-label={trophyName(trophy)}>
              <TrophyBall
                variant={trophy.season.name as Variant}
                score={trophy.score}
                rank={trophy.rank}
              />
              <span className={styles.name}>{trophyName(trophy)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** « Les objets »: the surprises of the secret codes and the gold plaques of the Scoop, never
 *  sold; each can be put forward on the press card. */
function Things({
  orgId,
  entries,
  plaques,
  coins,
  avatar,
}: {
  orgId: string;
  entries: CatalogEntry[];
  plaques: NonNullable<PressCard['plaques']>;
  coins: number;
  avatar: Avatar;
}) {
  const { t } = useTranslation('profile');
  return (
    <Card className={styles.panel} aria-label={t('collection.kinds.object')}>
      <h2 className={styles.heading}>{t('collection.kinds.object')}</h2>
      <p className={styles.hint}>{t('collection.objectsHint')}</p>
      {entries.length > 0 && (
        <ul className={styles.items}>
          {entries.map((entry) => (
            <Item key={entry.item.id} orgId={orgId} entry={entry} coins={coins} avatar={avatar} />
          ))}
        </ul>
      )}
      {plaques.length > 0 && <ScoopPlaques plaques={plaques} />}
    </Card>
  );
}

function SecretCode({ orgId }: { orgId: string }) {
  const { t } = useTranslation('profile');
  const { redeem } = useCollectionActions(orgId);
  const errors = useFormErrors(redeem.error);
  const expired = redeem.error instanceof ApiError && redeem.error.fields.code === 'expired';
  const [code, setCode] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    redeem.mutate(code.trim(), {
      onSuccess: ({ item }) => {
        toast.success(t('secret.unlocked', { name: t(`catalog.${item.key}`) }));
        setCode('');
      },
    });
  };

  return (
    <Card className={styles.panel} aria-label={t('secret.title')}>
      <h2 className={styles.heading}>{t('secret.title')}</h2>
      <form className={styles.secret} onSubmit={submit} noValidate>
        <Field
          label={t('secret.label')}
          value={code}
          maxLength={64}
          autoComplete="off"
          onChange={(event) => setCode(event.target.value)}
          error={
            errors.field('code') ? t(expired ? 'secret.expired' : 'secret.unknown') : undefined
          }
        />
        <Button type="submit" disabled={!code.trim() || redeem.isPending}>
          {t('secret.submit')}
        </Button>
      </form>
    </Card>
  );
}

export function CollectionPage() {
  const { t } = useTranslation('profile');
  const { orgId = '' } = useParams();
  const { state } = useLocation();
  // Back to the page that opened the collection (`state.from`), else to the press card.
  const from = (state as { from?: unknown } | null)?.from;
  const back =
    typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
      ? from
      : `/o/${orgId}/profil`;
  const org = useOrg(orgId);
  const catalog = useCatalog(orgId);
  // The engraved balls and the plaques come with the member's own press card.
  const card = usePressCard(orgId, org.data?.my_membership.id);
  if (!org.data || !catalog.data) return <p role="status">{t('common:shell.loading')}</p>;
  const me = org.data.my_membership;
  const deal = catalog.data.find((entry) => entry.discount_pct != null && !entry.coupon);

  return (
    <div className={styles.page}>
      <TopBar back={back} backLabel={t('collection.back')} />
      <div className={styles.top}>
        <h1 className={styles.title}>{t('collection.title')}</h1>
        <span className={styles.balance}>
          {t('collection.coins')} <Coins value={me.coins} />
        </span>
      </div>
      <p className={styles.hint}>{t('collection.hint')}</p>
      {deal && <Deal entry={deal} avatar={me.avatar} />}
      {KINDS.map((kind) => {
        const entries = catalog.data.filter((entry) => entry.item.kind === kind);
        return (
          <Card key={kind} className={styles.panel} aria-label={t(`collection.kinds.${kind}`)}>
            <h2 className={styles.heading}>{t(`collection.kinds.${kind}`)}</h2>
            {entries.length > 0 && (
              <ul className={styles.items}>
                {entries.map((entry) => (
                  <Item
                    key={entry.item.id}
                    orgId={orgId}
                    entry={entry}
                    coins={me.coins}
                    avatar={me.avatar}
                  />
                ))}
              </ul>
            )}
          </Card>
        );
      })}
      {card.data && <EngravedBalls trophies={card.data.trophies} />}
      <Things
        orgId={orgId}
        // The balls of the secret codes: the catalog only lists the ones the member owns.
        entries={catalog.data.filter((entry) => entry.item.kind === 'ball')}
        plaques={card.data?.plaques ?? []}
        coins={me.coins}
        avatar={me.avatar}
      />
      <SecretCode orgId={orgId} />
      <Link to={back} className={styles.back}>
        {t('collection.backToCard')}
      </Link>
    </div>
  );
}
