// « Les jeux de la semaine » on la une (canvas B-Accueil, B-Web-Accueil): each game of the week
// is a line to tap, its picture on the left (the season's ball for the race, the drawing as far
// as it shows for Pixel mystère), my record and attempts left, or the word's letters and the
// spaces, hyphens and apostrophes it has (« 9 LETTRES ET 1 ESPACE »). Only the games
// the editor kept for the week show (US12); Wordle, one word a day, is always there and
// says whether the member played today. The drawing under way says how long it has left and, to
// whoever can still find it, what finding it now would pay, right after (« FIN DANS 6 J 23 H ·
// +50 » and a gold laurel), that time in red once more than half of the newsroom found and the end
// came forward. Whoever found it or drew it sees it here as the newsroom does, masked and without
// its word (the server sends no more); a finder gets a blue « RÉSOLU » tag, and so does whoever
// found today's Wordle, whose line then only says « REVIENS DEMAIN » (the tag says it was found).
// La roue de la fortune is there every day too, unless the server hides it (FEATURE_WHEEL): the
// day's free spin, the spins kept, or tomorrow.
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { formatNumber } from '../../i18n';
import { Chip, Laurel } from '../../ui/components';
import { shortTimeLeft, useNow } from '../../ui/Countdown';
import { CrystalBall } from '../../ui/CrystalBall';
import { useGames, type Games } from './api';
import styles from './games.module.css';
import { gainAt } from './pixel-mystere/gain';
import { WheelThumb } from './wheel/WheelArt';
import { MysteryDrawing } from './pixel-mystere/MysteryDrawing';
import { wordShape } from './pixel-mystere/wordShape';

function pixelLine(t: TFunction<'games'>, pixel: Games['pixel'], now: number): ReactNode {
  if (!pixel) return t('box.pixelNone');
  if (pixel.state === 'finished') return t('box.pixelFinished', { word: pixel.word });
  const letters = wordShape(t, pixel);
  if (!pixel.ends_at) return letters;
  return (
    <>
      {letters}
      {' · '}
      <span className={pixel.rushed ? styles.gameRushed : undefined}>
        {t('box.pixelEnds', { left: shortTimeLeft(t, pixel.ends_at, now) })}
      </span>
    </>
  );
}

export function WeeklyGames({ orgId, size = 32 }: { orgId: string; size?: 32 | 48 }) {
  const { t } = useTranslation('games');
  const games = useGames(orgId);
  const now = useNow(60_000);
  if (!games.data) return null;
  const { runner, pixel, scheduled, wordle, wheel } = games.data;
  const wheelLine = !wheel
    ? null
    : wheel.free_spin
      ? wheel.spins > 0
        ? t('box.wheelLine_freeKept', { count: wheel.spins })
        : t('box.wheelLine_free')
      : wheel.spins > 0
        ? t('box.wheelLine_kept', { count: wheel.spins })
        : t('box.wheelLine_none');
  const thumb = { width: size, height: size };
  const gain = pixel?.state === 'active' ? gainAt(pixel, now) : null;

  return (
    <ul className={`${styles.gameList} ${size === 48 ? styles.gameListLarge : ''}`}>
      {runner && (
        <li>
          <Link to={`/o/${orgId}/jeux/course`} className={styles.gameLink}>
            <CrystalBall size={size} loops={0} />
            <span className={styles.gameText}>
              <span className={styles.gameTitle}>{t('box.runner')}</span>
              <span className={styles.gameLine}>
                {t('box.runnerLine', {
                  context: runner.my_best === null ? 'none' : undefined,
                  record: runner.my_best === null ? '' : formatNumber(runner.my_best),
                  left: runner.attempts_left,
                })}
              </span>
            </span>
          </Link>
        </li>
      )}
      {scheduled.includes('pixel') && (
        <li>
          <Link to={`/o/${orgId}/jeux/pixel`} className={styles.gameLink}>
            {pixel ? (
              <span className={styles.gameThumb} style={thumb}>
                <MysteryDrawing
                  size={pixel.size as 16 | 32}
                  revealed={pixel.revealed}
                  className={styles.gameDrawing}
                />
              </span>
            ) : (
              <span className={`${styles.gameThumb} ${styles.gameThumbEmpty}`} style={thumb} />
            )}
            <span className={styles.gameText}>
              <span className={styles.gameTitle}>
                {t('box.pixel')}
                {pixel?.found_by_me && (
                  <span className={styles.gameTag}>
                    <Chip variant="indigo">{t('box.solved')}</Chip>
                  </span>
                )}
              </span>
              <span className={styles.gameLine}>
                {pixelLine(t, pixel, now)}
                {gain != null && (
                  <>
                    {' · '}
                    <span className={styles.gameGain}>
                      +{gain} <Laurel tone="gold" label={t('box.pixelGain')} />
                    </span>
                  </>
                )}
              </span>
            </span>
          </Link>
        </li>
      )}
      <li>
        <Link to={`/o/${orgId}/jeux/wordle`} className={styles.gameLink}>
          <span className={`${styles.gameThumb} ${styles.wordleThumb}`} style={thumb} aria-hidden>
            W
          </span>
          <span className={styles.gameText}>
            <span className={styles.gameTitle}>
              {t('box.wordle')}
              {wordle.state === 'won' && (
                <span className={styles.gameTag}>
                  <Chip variant="indigo">{t('box.solved')}</Chip>
                </span>
              )}
            </span>
            <span className={styles.gameLine}>{t(`box.wordleLine_${wordle.state}`)}</span>
          </span>
        </Link>
      </li>
      {wheel && (
        <li>
          <Link to={`/o/${orgId}/jeux/roue`} className={styles.gameLink}>
            <span className={styles.gameThumb} style={thumb}>
              <WheelThumb size={size} />
            </span>
            <span className={styles.gameText}>
              <span className={styles.gameTitle}>{t('box.wheel')}</span>
              <span className={styles.gameLine}>{wheelLine}</span>
            </span>
          </Link>
        </li>
      )}
    </ul>
  );
}
