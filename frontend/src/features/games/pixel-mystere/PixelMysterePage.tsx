// Pixel mystère, from top to bottom. Under the intro, a word saying so in a week the editor left
// it out of (US12), when only the last drawing shows, with its word, once it ended. Then the
// drawing as far as it shows, who drew it right under it and the description they gave it, if
// any (no secret, even in play: plain text, its line breaks kept), and beside it its number of
// letters, spaces, hyphens and apostrophes, my guesses left today, who found and in what order,
// the word at the end. A drawing under way counts down to its end, in red with a word
// saying why once more than half of the newsroom found and the end came forward; once ended, it
// says when the next one starts. Finding the word plays the burst of a win. Whoever sees the whole
// drawing in play, having found or drawn it, switches above it between « Actuel », the drawing as
// the others see it, the first, and « Révélé ». Under the drawing and who found it, for everyone,
// the way into the museum of the drawings already played (PixelMuseumPage). Then, for journalists
// only, the drawings waiting their turn (the one in play shows above), each with the same counts
// and who drew it, the word, the drawing and the description of one's own only; and at the
// bottom, a drawing to post with the pixel editor, its words and, if one wants, a description.
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { formatDate, formatNumber } from '../../../i18n';
import { useCelebration } from '../../../ui/Celebration';
import { Button, Field, Icon, Segmented, uiStyles } from '../../../ui/components';
import { Countdown, useNow } from '../../../ui/Countdown';
import { PixelImage } from '../../../ui/PixelImage';
import { toast } from '../../../ui/Toaster';
import { useFormErrors } from '../../forms';
import { useOrg } from '../../orgs/api';
import { PixelEditor } from '../../pixel-editor/PixelEditor';
import {
  useGames,
  useGuess,
  usePixel,
  usePixelQueue,
  usePostPuzzle,
  type PixelStatus,
} from '../api';
import styles from '../games.module.css';
import { GainNow } from './GainNow';
import { MuseumBuilding } from './MuseumBuilding';
import { MysteryDrawing } from './MysteryDrawing';
import { wordShape } from './wordShape';

// « jeudi 10 décembre à 12:00 ».
const DAY_AND_TIME: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
};

// A drawing's description, at most (the server's `PixelDescription`).
const DESCRIPTION_MAX = 280;

// Once the game ended, when the next drawing starts: at 12:00 after the end, or after the end it
// had when everyone found it (`next_start_at`); once that time is past, as soon as one is posted.
function NextDrawing({ at }: { at: string | null }) {
  const { t } = useTranslation('games');
  const now = useNow(60_000);
  return (
    <p className={styles.text}>
      {at && Date.parse(at) > now
        ? t('pixel.finished', { date: formatDate(at, DAY_AND_TIME) })
        : t('pixel.finishedNow')}
    </p>
  );
}

function GuessForm({
  guess,
  status,
  onFound,
}: {
  guess: ReturnType<typeof useGuess>;
  status: PixelStatus;
  onFound: () => void;
}) {
  const { t } = useTranslation('games');
  const errors = useFormErrors(guess.error);
  const [word, setWord] = useState('');
  const left = status.guesses_left_today;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const tried = word.trim();
    if (!tried) return;
    guess.mutate(word, {
      onSuccess: (answer) => {
        setWord('');
        if (!answer.correct) toast.error(t('pixel.wrong', { word: tried }));
        else {
          toast.success(t('pixel.right', { laurels: answer.laurels }));
          onFound();
        }
      },
    });
  };

  return (
    <form className={styles.guess} onSubmit={submit} noValidate>
      {left > 0 && (
        <>
          <Field
            label={t('pixel.guess')}
            value={word}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => setWord(event.target.value)}
            error={errors.field('word')}
          />
          <Button type="submit" disabled={guess.isPending}>
            {t('pixel.submit')}
          </Button>
        </>
      )}
      <p className={styles.text}>
        {left > 0 ? t('pixel.left', { count: left }) : t('pixel.noneLeft')}
      </p>
    </form>
  );
}

type View = 'current' | 'revealed';
const VIEWS: View[] = ['current', 'revealed'];

function Puzzle({ orgId, status, on }: { orgId: string; status: PixelStatus; on: boolean }) {
  const { t } = useTranslation('games');
  const guess = useGuess(orgId);
  // Here rather than in the form, which goes as soon as the word is found.
  const [celebration, celebrate] = useCelebration();
  // For whoever sees the whole drawing in play: the drawing as the others see it, or whole.
  const [view, setView] = useState<View>('current');
  const masked = view === 'current' ? status.masked : null;
  const total = status.size * status.size;
  const message =
    status.state === 'finished'
      ? null
      : status.mine
        ? t('pixel.mine')
        : status.found_by_me
          ? t('pixel.found')
          : null;
  return (
    <div className={styles.pixel}>
      <div className={styles.pixelDrawing}>
        {status.masked != null && (
          <div className={styles.pixelView}>
            <Segmented
              label={t('pixel.view.label')}
              options={VIEWS.map((value) => ({ value, label: t(`pixel.view.${value}`) }))}
              value={view}
              onChange={setView}
            />
          </div>
        )}
        <MysteryDrawing
          size={status.size}
          revealed={masked ?? status.revealed}
          label={t('pixel.drawing', {
            // Switched to the whole drawing, every pixel shows; else those shown to all so far.
            shown: status.masked != null && masked == null ? total : status.revealed_count,
            total,
          })}
        />
        <section className={styles.section} aria-labelledby="pixel-author">
          <h2 id="pixel-author" className={styles.sectionTitle}>
            {t('pixel.author')}
          </h2>
          <p className={styles.authorLine}>
            <PixelImage image={status.author.avatar} size={24} />
            <span className={styles.name}>{status.author.pseudo}</span>
          </p>
          {/* As typed: plain text, its line breaks kept. */}
          {status.description && <p className={styles.pixelDescription}>{status.description}</p>}
        </section>
      </div>
      <div className={styles.pixelSide}>
        <p className={styles.label}>
          {wordShape(t, status)}
          <br />
          {t('pixel.shown', {
            shown: formatNumber(status.revealed_count),
            total: formatNumber(total),
          })}
        </p>
        <GainNow status={status} />
        {status.state === 'active' && status.ends_at && (
          <>
            <Countdown until={status.ends_at} label={t('pixel.countdown')} danger={status.rushed} />
            {status.rushed && <p className={styles.rushed}>{t('pixel.rushed')}</p>}
            <p className={styles.label}>
              {t('pixel.endsAt', {
                date: formatDate(status.ends_at, DAY_AND_TIME).toUpperCase(),
              })}
            </p>
          </>
        )}
        {status.words && (
          <p className={styles.word}>
            {t('pixel.word', { count: status.words.length, word: status.words.join(' · ') })}
          </p>
        )}
        {status.author_earned != null && (
          <p className={styles.label}>
            {t('pixel.authorEarned', { laurels: formatNumber(status.author_earned) })}
          </p>
        )}
        {message && <p className={styles.text}>{message}</p>}
        {status.state === 'finished' && on && <NextDrawing at={status.next_start_at} />}
        {status.state === 'active' && !status.mine && !status.found_by_me && (
          <GuessForm guess={guess} status={status} onFound={celebrate} />
        )}
        <section className={styles.section} aria-labelledby="pixel-finds">
          <h2 id="pixel-finds" className={styles.sectionTitle}>
            {t('pixel.finds')}
          </h2>
          {status.finds.length === 0 ? (
            <p className={styles.note}>{t('pixel.nobody')}</p>
          ) : (
            <ol className={styles.top}>
              {status.finds.map((find) => (
                <li key={find.member.id}>
                  <span className={styles.rank}>{find.rank}</span>
                  <PixelImage image={find.member.avatar} size={24} />
                  <span className={styles.name}>{find.member.pseudo}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      {celebration}
    </div>
  );
}

/** The drawings waiting their turn, for the journalists: who drew each, and the word and the
 *  drawing of one's own only. */
function PixelQueue({ orgId }: { orgId: string }) {
  const { t } = useTranslation('games');
  const queue = usePixelQueue(orgId, true);
  // The server lists the drawing in play too (posting one looks for it there, as it may start at
  // once), but the page shows it above.
  const waiting = queue.data?.filter((item) => item.state !== 'active') ?? [];
  if (waiting.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="pixel-queue">
      <h2 id="pixel-queue" className={styles.sectionTitle}>
        {t('pixel.queue.title')}
      </h2>
      <ul className={styles.queue}>
        {waiting.map((item) => (
          <li key={item.puzzle_id}>
            {item.drawing ? (
              <PixelImage image={item.drawing} size={32} avatar={false} />
            ) : (
              <span className={styles.secret} aria-hidden="true">
                ?
              </span>
            )}
            <span>
              <span className={styles.label}>
                {t('pixel.queue.queued')} ·{' '}
                {t('pixel.queue.item', { size: item.size, shape: wordShape(t, item) })}
              </span>
              {item.words ? (
                <>
                  <span className={styles.text}>
                    {t('pixel.queue.mine', { word: item.words.join(' · ') })}
                  </span>
                  {item.description && (
                    <span className={styles.queueDescription}>{item.description}</span>
                  )}
                </>
              ) : (
                <span className={`${styles.text} ${styles.queueAuthor}`}>
                  <PixelImage image={item.author.avatar} size={24} />
                  {t('pixel.queue.by', { pseudo: item.author.pseudo })}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PostPuzzle({ orgId, unlocked, on }: { orgId: string; unlocked: number[]; on: boolean }) {
  const { t } = useTranslation('games');
  const post = usePostPuzzle(orgId);
  const errors = useFormErrors(post.error);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [others, setOthers] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const descriptionId = useId();
  const descriptionError = errors.field('description');

  return (
    <section className={styles.section} aria-labelledby="pixel-post">
      <h2 id="pixel-post" className={styles.sectionTitle}>
        {t('pixel.post.title')}
      </h2>
      <p className={styles.text}>{t('pixel.post.text')}</p>
      {open ? (
        <>
          <Field
            label={t('pixel.post.word')}
            hint={t('pixel.post.wordHint')}
            value={word}
            maxLength={24}
            autoComplete="off"
            onChange={(event) => setWord(event.target.value)}
            error={errors.field('word') ?? undefined}
          />
          {others.map((other, index) => (
            <div key={index} className={styles.wordRow}>
              <Field
                label={t('pixel.post.otherWord', { count: index + 2 })}
                value={other}
                maxLength={24}
                autoComplete="off"
                onChange={(event) =>
                  setOthers(others.map((w, i) => (i === index ? event.target.value : w)))
                }
                error={index === 0 ? (errors.field('other_words') ?? undefined) : undefined}
              />
              <Button
                variant="secondary"
                className={styles.wordRemove}
                aria-label={t('pixel.post.removeWord', { count: index + 2 })}
                title={t('pixel.post.removeWord', { count: index + 2 })}
                onClick={() => setOthers(others.filter((_, i) => i !== index))}
              >
                <Icon name="minus" />
              </Button>
            </div>
          ))}
          {others.length < 4 && (
            <div>
              <Button variant="secondary" onClick={() => setOthers([...others, ''])}>
                <Icon name="plus" /> {t('pixel.post.addWord')}
              </Button>
            </div>
          )}
          {/* A caption everyone reads from the start, under the drawing and in the museum. */}
          <div className={uiStyles.field}>
            <label htmlFor={descriptionId} className={uiStyles.fieldLabel}>
              {t('pixel.post.description')}
            </label>
            <textarea
              id={descriptionId}
              className={styles.descriptionInput}
              rows={3}
              value={description}
              maxLength={DESCRIPTION_MAX}
              onChange={(event) => setDescription(event.target.value)}
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={[
                `${descriptionId}-hint`,
                `${descriptionId}-left`,
                descriptionError && `${descriptionId}-error`,
              ]
                .filter(Boolean)
                .join(' ')}
            />
            <span id={`${descriptionId}-hint`} className={uiStyles.fieldHint}>
              {t('pixel.post.descriptionHint')}
            </span>
            <span id={`${descriptionId}-left`} className={uiStyles.fieldHint}>
              {t('pixel.post.descriptionLeft', { count: DESCRIPTION_MAX - description.length })}
            </span>
            {descriptionError && (
              <span id={`${descriptionId}-error`} role="alert" className={uiStyles.fieldError}>
                {descriptionError}
              </span>
            )}
          </div>
          <PixelEditor
            sizes={[16, 32]}
            unlocked={unlocked}
            title={t('pixel.post.editor')}
            saveLabel={t('pixel.post.save')}
            busy={post.isPending}
            error={errors.field('drawing')}
            onCancel={() => setOpen(false)}
            onSave={(drawing) =>
              post.mutate(
                {
                  drawing,
                  word,
                  other_words: others.map((w) => w.trim()).filter(Boolean),
                  description: description.trim() || null,
                },
                {
                  onSuccess: (posted) => {
                    setOpen(false);
                    setWord('');
                    setOthers([]);
                    setDescription('');
                    toast.success(
                      t(
                        posted.state === 'active'
                          ? 'pixel.post.started'
                          : on
                            ? 'pixel.post.queued'
                            : 'pixel.post.queuedOff',
                      ),
                    );
                  },
                },
              )
            }
          />
        </>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            post.reset();
            setOpen(true);
          }}
        >
          {t('pixel.post.open')}
        </Button>
      )}
    </section>
  );
}

export function PixelMysterePage() {
  const { t } = useTranslation('games');
  const { orgId = '' } = useParams();
  const games = useGames(orgId);
  const pixel = usePixel(orgId);
  const org = useOrg(orgId);
  if (!games.data || pixel.data === undefined || !org.data)
    return <p role="status">{t('common:shell.loading')}</p>;
  const me = org.data.my_membership;
  const status = pixel.data;
  const on = games.data.scheduled.includes('pixel');

  return (
    <article className={styles.page}>
      <Link to={`/o/${orgId}`} className={styles.back}>
        <Icon name="chevronLeft" size={12} />
        {t('pixel.back')}
      </Link>
      <h1 className={styles.title}>{t('pixel.title')}</h1>
      <p className={styles.text}>{t('pixel.intro')}</p>
      {!on && <p className={styles.note}>{t('pixel.off')}</p>}
      {status ? (
        <Puzzle key={status.puzzle_id} orgId={orgId} status={status} on={on} />
      ) : (
        on && <p className={styles.note}>{t('pixel.none')}</p>
      )}
      <Link to={`/o/${orgId}/jeux/pixel/musee`} className={styles.museumEntry}>
        <span className={styles.museumEntryIcon}>
          <MuseumBuilding />
        </span>
        <span className={styles.gameText}>
          <span className={styles.museumEntryTitle}>{t('pixel.museum.title')}</span>
          <span className={styles.gameLine}>{t('pixel.museum.line')}</span>
        </span>
        <Icon name="chevronRight" size={12} />
      </Link>
      {me.role !== 'reader' && (
        <>
          <PixelQueue orgId={orgId} />
          <PostPuzzle orgId={orgId} unlocked={me.unlocked_colors} on={on} />
        </>
      )}
    </article>
  );
}
