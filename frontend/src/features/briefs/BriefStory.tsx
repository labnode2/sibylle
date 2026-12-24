// A brief (« brève ») in the presentation its author chose: the image above the text (« En
// tête »), beside it (« À côté »), or behind the title and the subtitle (« En fond »). A brief
// without an image keeps its text: « En fond » then sets its title on an ink plate. Four sizes:
// la une's headline (`lead`), a story of « En bref » or the list (`card`), the small story beside
// the games on a phone (`mini`, its title alone), and its own page (`page`, the whole text).
// Linked (`to`), the whole story opens the brief, its image included: one link laid over it,
// named by the title, and nothing changes on hover at la une.
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Chip } from '../../ui/components';
import type { Brief, BriefState } from './api';
import styles from './briefs.module.css';

export type BriefSize = 'lead' | 'card' | 'mini' | 'page';

/** What a story shows: a brief, or the form's draft for its preview. */
export type BriefView = Pick<Brief, 'title' | 'subtitle' | 'description' | 'layout' | 'image_url'>;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** « BRÈVE · PAR HUGO » (« À LA UNE · … » for la une's headline), then the time when given, and
 *  « 3 MESSAGES » once its discussion has some, as a prono's line says them. */
export function useBriefKicker() {
  const { t } = useTranslation('briefs');
  return (
    brief: Pick<Brief, 'created_by' | 'message_count'>,
    { headline = false, time }: { headline?: boolean; time?: string } = {},
  ) =>
    [
      t(headline ? 'kickerUne' : 'kicker', { author: brief.created_by.pseudo.toUpperCase() }),
      time,
      brief.message_count > 0 && t('messages', { count: brief.message_count }),
    ]
      .filter(Boolean)
      .join(' · ');
}

/** « BROUILLON » or « PROGRAMMÉE », on a brief not published yet. */
export function BriefTag({ state }: { state: BriefState }) {
  const { t } = useTranslation('briefs');
  if (state === 'published') return null;
  return <Chip variant={state === 'draft' ? 'indigo' : 'ink'}>{t(`tag.${state}`)}</Chip>;
}

export function BriefStory({
  brief,
  size,
  kicker,
  to,
  state,
  heading = 'h2',
  imageAlt = '',
  children,
}: {
  brief: BriefView;
  size: BriefSize;
  kicker: string;
  /** The brief's page: the whole story leads there. */
  to?: string;
  state?: unknown;
  heading?: 'h1' | 'h2' | 'h3';
  imageAlt?: string;
  /** Under the text: la une's links, the page's buttons. */
  children?: ReactNode;
}) {
  const { layout, image_url: image } = brief;
  const Heading = heading;
  const titleId = useId();
  const head = (
    <>
      <span className={styles.kicker}>{kicker}</span>
      <Heading id={titleId} className={styles.title}>
        {brief.title}
      </Heading>
      {brief.subtitle && size !== 'mini' && <p className={styles.subtitle}>{brief.subtitle}</p>}
    </>
  );
  // As typed: plain text, its line breaks kept; cut after a few lines outside its page.
  const text = brief.description && size !== 'mini' && (
    <p className={styles.text}>{brief.description}</p>
  );
  const picture = image && (
    <img src={image} alt={imageAlt} className={styles.image} loading="lazy" decoding="async" />
  );

  return (
    <article
      className={cx(
        styles.story,
        styles[layout],
        styles[size],
        !image && styles.noImage,
        to && styles.linked,
      )}
    >
      {to && <Link to={to} state={state} className={styles.hit} aria-labelledby={titleId} />}
      {layout === 'cover' ? (
        <>
          <div className={styles.coverBox}>
            {picture}
            <div className={styles.overlay}>{head}</div>
          </div>
          {(text || children) && (
            <div className={styles.body}>
              {text}
              {children && <div className={styles.actions}>{children}</div>}
            </div>
          )}
        </>
      ) : (
        <>
          {picture && <div className={styles.media}>{picture}</div>}
          <div className={styles.body}>
            {head}
            {text}
            {children && <div className={styles.actions}>{children}</div>}
          </div>
        </>
      )}
    </article>
  );
}
