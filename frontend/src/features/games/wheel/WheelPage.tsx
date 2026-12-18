// La roue de la fortune: one free spin a day (Paris), and the spins won kept for later. The server
// draws; the wheel turns to the sector it drew and slows down, then, on the chest, the chest shakes
// until the member clicks it, and loses its lid to its prize. What the spin gave pops up once the
// wheel or the chest has stopped
// (SpinResultDialog), and only then do the laurels, the coins and the catalog's prices follow. The
// Scoop plays the burst of a win. Each prize has its 32 × 32 pixel art: in that popup, out of the
// chest for the chest's prizes, and on its card among the chances. Under the wheel: every sector's
// chance, a card each, and on a card a small square with how many of that prize the member holds:
// spins kept, Wordle wins still to double, coupons waiting for a purchase, plaques of the Scoop.
// A click on a card shows the prize in detail, and how many times the newsroom drew it
// (PrizeInfoDialog).
// On the dev server, under the button, a switch chooses what every spin gives (DevForce).
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useCelebration } from '../../../ui/Celebration';
import { formatNumber } from '../../../i18n';
import { Button, Icon } from '../../../ui/components';
import { shortTimeLeft, useNow } from '../../../ui/Countdown';
import { useSpin, useWheel, type WheelSpin, type WheelStatus } from '../api';
import games from '../games.module.css';
import { DevForce } from './DevForce';
import { sliceColor } from './pixelArt';
import { PrizeArt } from './PrizeArt';
import { PrizeInfoDialog, type PrizeInfo } from './PrizeInfoDialog';
import type { PrizeArtKey } from './prizeArt';
import prizeStyles from './prizeArt.module.css';
import { SpinResultDialog, useOutcome } from './SpinResultDialog';
import { PixelChest, PixelWheel, type Landing } from './WheelArt';
import styles from './wheel.module.css';

type Phase = 'spinning' | 'chest' | 'done';
type Turn = { result: WheelSpin; landing: Landing; phase: Phase };

const percent = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
/** « 3,4 % » from a weight per mille. */
const pct = (perMille: number) => `${percent.format(perMille / 10)}\u00a0%`;

/** A prize's card: its picture, its name and its chance, under a band of its colour on the wheel;
 *  in its top right corner, how many of it the member holds, when there are some. A button: it
 *  opens the prize's detail. */
function PrizeCard({
  art,
  name,
  chance,
  colour,
  held = 0,
  scoop = false,
  onOpen,
}: {
  art: PrizeArtKey;
  name: string;
  chance: number;
  colour: string;
  held?: number;
  scoop?: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation('games');
  return (
    <li className={prizeStyles.cardItem}>
      <button
        type="button"
        className={`${prizeStyles.card} ${scoop ? prizeStyles.cardScoop : ''}`}
        style={{ '--slice': colour } as CSSProperties}
        onClick={onOpen}
      >
        {held > 0 && (
          <span className={prizeStyles.held} aria-label={t('wheel.held', { count: held })}>
            {formatNumber(held)}
          </span>
        )}
        <PrizeArt art={art} size={64} />
        <span className={prizeStyles.cardName}>{name}</span>
        <span className={prizeStyles.cardChance}>{pct(chance)}</span>
      </button>
    </li>
  );
}

/** Every slice's chance, a card each, then the chest: a wide card holding its own prizes, each
 *  with its chance on a spin. A click on a card, or on the chest's name, shows its detail. */
function Odds({ orgId, status }: { orgId: string; status: WheelStatus }) {
  const { t } = useTranslation('games');
  const [shown, setShown] = useState<PrizeInfo | null>(null);
  const coupons = (kind: WheelStatus['coupons'][number]['kind']) =>
    status.coupons.filter((coupon) => coupon.kind === kind).length;
  // What the member holds of each prize; the gains paid at once (laurels, coins) hold nothing, and
  // a « Rafale »'s spins count with the spins kept.
  const held: Partial<Record<PrizeArtKey, number>> = {
    respin: status.spins,
    wordle_double: status.wordle_doubles,
    color_coupon: coupons('color'),
    frame_coupon: coupons('frame'),
    animation_coupon: coupons('animation'),
    scoop: status.plaques.length,
  };
  const chestSector = status.sectors.find((sector) => sector.slice === 'chest');
  const chest = chestSector?.weight ?? 0;
  const chestTotal = status.chest.reduce((sum, prize) => sum + prize.weight, 0);
  const chestInfo: PrizeInfo = {
    key: 'chest',
    name: t('wheel.slice.chest'),
    chance: chest,
    drawn: chestSector?.drawn ?? 0,
    drawnMine: chestSector?.drawn_mine ?? 0,
  };
  return (
    <section className={games.section} aria-labelledby="wheel-lots">
      <h2 id="wheel-lots" className={games.sectionTitle}>
        {t('wheel.lots')}
      </h2>
      <ul className={prizeStyles.cards}>
        {status.sectors.map(({ slice, weight, drawn, drawn_mine }) =>
          slice === 'chest' ? null : (
            <PrizeCard
              key={slice}
              art={slice}
              name={t(`wheel.slice.${slice}`)}
              chance={weight}
              colour={sliceColor(slice)}
              held={held[slice]}
              onOpen={() =>
                setShown({
                  key: slice,
                  name: t(`wheel.slice.${slice}`),
                  chance: weight,
                  drawn,
                  drawnMine: drawn_mine,
                })
              }
            />
          ),
        )}
        {chest > 0 && (
          <li className={prizeStyles.chestCard} aria-labelledby="wheel-chest">
            <button
              type="button"
              className={prizeStyles.chestHead}
              onClick={() => setShown(chestInfo)}
            >
              <span id="wheel-chest" className={prizeStyles.cardName}>
                {t('wheel.slice.chest')}
              </span>
              <span className={prizeStyles.cardChance}>{pct(chest)}</span>
            </button>
            <ul className={prizeStyles.cards}>
              {status.chest.map(({ prize, weight, drawn, drawn_mine }) => {
                const chance = (chest * weight) / chestTotal;
                return (
                  <PrizeCard
                    key={prize}
                    art={prize}
                    name={t(`wheel.prize.${prize}`)}
                    chance={chance}
                    colour={sliceColor('chest')}
                    held={held[prize]}
                    scoop={prize === 'scoop'}
                    onOpen={() =>
                      setShown({
                        key: prize,
                        name: t(`wheel.prize.${prize}`),
                        chance,
                        drawn,
                        drawnMine: drawn_mine,
                        inChest: { weight, total: chestTotal },
                      })
                    }
                  />
                );
              })}
            </ul>
          </li>
        )}
      </ul>
      {status.coupons.length > 0 && (
        <Link to={`/o/${orgId}/collection`} className={games.back}>
          {t('wheel.useCoupons')}
          <Icon name="chevronRight" size={12} />
        </Link>
      )}
      <PrizeInfoDialog
        orgId={orgId}
        prize={shown}
        holder={status.flash_holder}
        onClose={() => setShown(null)}
      />
    </section>
  );
}

export function WheelPage() {
  const { t } = useTranslation('games');
  const { orgId = '' } = useParams();
  const wheel = useWheel(orgId);
  const { spin, settle } = useSpin(orgId);
  const [turn, setTurn] = useState<Turn | null>(null);
  // The spin whose popup was closed.
  const [closed, setClosed] = useState<number | null>(null);
  const outcome = useOutcome();
  const [celebration, celebrate] = useCelebration();
  const now = useNow(30_000);

  const phase = turn?.phase;
  const key = turn?.landing.key;
  const scoop = turn?.result.prize === 'scoop';
  // Once the spin has said what it gave: the rest of the app follows.
  useEffect(() => {
    if (phase !== 'done') return;
    settle();
    if (scoop) celebrate();
  }, [phase, key, scoop, settle, celebrate]);

  const stopped = useCallback(
    () =>
      setTurn((current) =>
        current?.phase === 'spinning'
          ? { ...current, phase: current.result.prize ? 'chest' : 'done' }
          : current,
      ),
    [],
  );
  const opened = useCallback(
    () =>
      setTurn((current) => (current?.phase === 'chest' ? { ...current, phase: 'done' } : current)),
    [],
  );

  if (!wheel.data) return <p role="status">{t('common:shell.loading')}</p>;
  const status = wheel.data;
  const busy = spin.isPending || (turn !== null && turn.phase !== 'done');
  const canSpin = status.free_spin || status.spins > 0;
  const chestShown = turn?.result.prize != null && turn.phase !== 'spinning';
  const go = () => {
    if (busy) return;
    spin.mutate(undefined, {
      onSuccess: (result) =>
        setTurn({
          result,
          landing: { sector: result.sector, key: Date.now() },
          phase: 'spinning',
        }),
    });
  };
  const spinsLine = status.free_spin
    ? status.spins > 0
      ? t('wheel.freeAndKept', { count: status.spins })
      : t('wheel.free')
    : status.spins > 0
      ? t('wheel.kept', { count: status.spins })
      : null;

  return (
    <div className={games.page}>
      {celebration}
      <Link to={`/o/${orgId}`} className={games.back}>
        <Icon name="chevronLeft" size={12} />
        {t('wheel.back')}
      </Link>
      <h1 className={games.title}>{t('wheel.title')}</h1>
      <p className={games.text}>{t('wheel.intro')}</p>

      <div className={styles.stage}>
        {/* The chest takes the wheel's place once it stopped on it; the wheel, only hidden, keeps
            where it stopped for the next spin. */}
        <div hidden={Boolean(chestShown)}>
          <PixelWheel
            sectors={status.sectors}
            landing={turn?.landing ?? null}
            onStopped={stopped}
            label={t('wheel.wheelLabel')}
          />
        </div>
        {chestShown && turn?.result.prize && (
          <PixelChest
            key={turn.landing.key}
            prize={turn.result.prize}
            onOpened={opened}
            label={t('wheel.chestOpen')}
            hint={t('wheel.chestHint')}
          />
        )}
        {/* For screen readers; the eyes have the wheel, the chest and the popup. */}
        <p className="visually-hidden" role="status">
          {turn?.phase === 'done'
            ? Object.values(outcome(turn.result)).join(' ')
            : turn?.phase === 'chest'
              ? t('wheel.chestOpening')
              : turn
                ? t('wheel.turning')
                : null}
        </p>
        <div className={styles.spinRow}>
          {canSpin ? (
            <Button onClick={go} disabled={busy}>
              {t('wheel.spin')}
            </Button>
          ) : (
            !busy && (
              <p className={games.note}>
                {t('wheel.none', { left: shortTimeLeft(t, status.next_free_at, now) })}
              </p>
            )
          )}
          {spinsLine && <p className={games.note}>{spinsLine}</p>}
        </div>
        {import.meta.env.DEV && <DevForce orgId={orgId} status={status} />}
      </div>
      <p className={games.note}>{t('wheel.rules')}</p>

      <SpinResultDialog
        result={turn?.phase === 'done' ? turn.result : null}
        open={turn?.phase === 'done' && closed !== turn.landing.key}
        onClose={() => setClosed(turn?.landing.key ?? null)}
        onAgain={
          turn && (turn.result.status.free_spin || turn.result.status.spins > 0) ? go : undefined
        }
      />

      <Odds orgId={orgId} status={status} />
    </div>
  );
}
