// Reactions under a prono or a brief, any emoji (research.md J21): the five quick ones always
// first, then every other emoji given, in the order first given, and « + » to pick any emoji. One
// press adds yours, a second takes it back. The mouse resting on a reaction, a long press (with
// a finger or the mouse) or the keyboard's focus shows who gave it: « Toi, Cami et Léo ». Counts
// follow `reaction.changed` through the prono's or the brief's topic.
import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '../../ui/components';
import { useEmojiPicker } from '../../ui/emoji/EmojiPicker';
import { useBrief, useBriefReact } from '../briefs/api';
import { useProno, useReact } from './api';
import styles from './pronos.module.css';
import { quickName, shownReactions } from './reactions';

/** What the server says of a prono's or a brief's reactions. */
export type Reactions = {
  reactions: Record<string, number>;
  my_reactions: string[];
  reactors: Record<string, string[]>;
};

/** How long the mouse rests, and a press lasts, before « who » shows, in ms. */
export const HOVER_DELAY = 250;
export const LONG_PRESS = 450;
/** Names shown in full; beyond, « et 4 autres ». */
const MAX_NAMES = 10;

type Shown = { emoji: string; by: 'hover' | 'press' | 'focus' };

export function ReactionBar({
  data,
  pending,
  onReact,
}: {
  data: Reactions;
  pending: boolean;
  onReact: (emoji: string, on: boolean) => void;
}) {
  const { t } = useTranslation('pronos');
  // The emoji you just gave pops once.
  const [popped, setPopped] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // A long press shows who and is not a press.
  const held = useRef(false);
  const bar = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const tipId = useId();
  const mine = new Set(data.my_reactions);
  const picker = useEmojiPicker((emoji) => {
    setPopped(emoji);
    if (!mine.has(emoji)) onReact(emoji, true);
  });

  const later = (then: () => void, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(then, delay);
  };
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);

  // A press anywhere closes what a long press opened (the next one may open it again).
  useEffect(() => {
    if (shown?.by !== 'press') return;
    const close = () => setShown(null);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [shown]);

  // Above its button, or under it near the top of the screen, and within the bar.
  useLayoutEffect(() => {
    const box = bar.current;
    const bubble = tip.current;
    const button = shown && buttons.current.get(shown.emoji);
    if (!box || !bubble || !button) return;
    const centre = button.offsetLeft + button.offsetWidth / 2 - bubble.offsetWidth / 2;
    const left = Math.max(0, Math.min(centre, box.clientWidth - bubble.offsetWidth));
    const above = button.getBoundingClientRect().top > bubble.offsetHeight + 16;
    bubble.style.left = `${left}px`;
    bubble.style.top = above
      ? `${button.offsetTop - bubble.offsetHeight - 8}px`
      : `${button.offsetTop + button.offsetHeight + 8}px`;
  }, [shown, data]);

  /** « Toi, Cami et Léo », « Personne pour l'instant ». */
  function who(emoji: string): string {
    const names = [
      ...(mine.has(emoji) ? [t('reactions.you')] : []),
      ...(data.reactors[emoji] ?? []),
    ];
    if (names.length === 0) return t('reactions.nobody');
    const listed =
      names.length > MAX_NAMES
        ? [
            ...names.slice(0, MAX_NAMES - 1),
            t('reactions.others', { count: names.length - MAX_NAMES + 1 }),
          ]
        : names;
    return new Intl.ListFormat('fr', { type: 'conjunction' }).format(listed);
  }

  const name = (emoji: string) => {
    const quick = quickName(emoji);
    return quick ? t(`reactions.${quick}`) : undefined;
  };

  return (
    <div
      ref={bar}
      className={styles.reactions}
      role="group"
      aria-label={t('reactions.label')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && shown) setShown(null);
      }}
    >
      {shownReactions(data.reactions).map((emoji) => {
        const count = data.reactions[emoji] ?? 0;
        const pressed = mine.has(emoji);
        const hide = (by: Shown['by']) => setShown((now) => (now?.by === by ? null : now));
        return (
          <button
            key={emoji}
            ref={(element) => {
              if (element) buttons.current.set(emoji, element);
              else buttons.current.delete(emoji);
            }}
            type="button"
            className={styles.reaction}
            aria-pressed={pressed}
            aria-label={t('reactions.button', { name: name(emoji) ?? emoji, count })}
            aria-describedby={shown?.emoji === emoji ? tipId : undefined}
            disabled={pending}
            onPointerEnter={(event: PointerEvent) => {
              if (event.pointerType === 'mouse')
                later(() => setShown({ emoji, by: 'hover' }), HOVER_DELAY);
            }}
            onPointerLeave={() => {
              cancel();
              hide('hover');
            }}
            onPointerDown={() => {
              held.current = false;
              later(() => {
                held.current = true;
                setShown({ emoji, by: 'press' });
              }, LONG_PRESS);
            }}
            onPointerUp={cancel}
            onPointerCancel={cancel}
            // The phone's menu of a long press would hide who.
            onContextMenu={(event) => event.preventDefault()}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) setShown({ emoji, by: 'focus' });
            }}
            onBlur={() => hide('focus')}
            onClick={() => {
              if (held.current) {
                held.current = false;
                return;
              }
              setShown(null);
              onReact(emoji, !pressed);
              setPopped(pressed ? null : emoji);
            }}
          >
            <span
              className={popped === emoji ? `${styles.glyph} ${styles.popped}` : styles.glyph}
              aria-hidden="true"
              onAnimationEnd={() => setPopped(null)}
            >
              {emoji}
            </span>
            {count > 0 && (
              <span className={styles.count} aria-hidden="true">
                {count}
              </span>
            )}
          </button>
        );
      })}
      <button
        type="button"
        className={`${styles.reaction} ${styles.reactionAdd}`}
        aria-haspopup="dialog"
        aria-label={t('reactions.add')}
        title={t('reactions.add')}
        onClick={picker.open}
      >
        <span className={styles.glyph} aria-hidden="true">
          🙂
        </span>
        <Icon name="plus" size={10} />
      </button>
      {shown && (
        <div ref={tip} id={tipId} role="tooltip" className={styles.who}>
          <span className={styles.whoHead}>
            <span className={styles.whoEmoji} aria-hidden="true">
              {shown.emoji}
            </span>
            {name(shown.emoji)}
          </span>
          <span>{who(shown.emoji)}</span>
        </div>
      )}
      {picker.element}
    </div>
  );
}

/** The reactions under a published prono. */
export function PronoReactions({ orgId, pronoId }: { orgId: string; pronoId: string }) {
  const prono = useProno(orgId, pronoId);
  const react = useReact(orgId, pronoId);
  if (!prono.data) return null;
  return (
    <ReactionBar
      data={prono.data}
      pending={react.isPending}
      onReact={(emoji, on) => react.mutate({ emoji, on })}
    />
  );
}

/** The reactions under a brief. */
export function BriefReactions({ orgId, briefId }: { orgId: string; briefId: string }) {
  const brief = useBrief(orgId, briefId);
  const react = useBriefReact(orgId, briefId);
  if (!brief.data) return null;
  return (
    <ReactionBar
      data={brief.data}
      pending={react.isPending}
      onReact={(emoji, on) => react.mutate({ emoji, on })}
    />
  );
}
