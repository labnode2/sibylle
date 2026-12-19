// The emoji picker (research.md J21): a dialog to pick any emoji, with a search on their French
// names and keywords, the emojis used last on this device, Emojibase's nine groups and the skin
// tone. The arrows move from emoji to emoji, Enter or a click picks one and closes the dialog,
// Escape closes it. An emoji typed or pasted in the search, with a phone's keyboard, is offered
// too. The emojis are drawn only while the dialog is open.
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { Icon } from '../components';
import {
  GROUPS,
  TONES,
  inTone,
  loadEmojis,
  search,
  typedEmojis,
  type Group,
  type PickerEmoji,
  type Tone,
} from './data';
import styles from './emoji.module.css';
import { recentEmojis, rememberEmoji, saveTone, savedTone } from './memory';

/** The emoji on each group's tab. */
const GROUP_ICONS: Record<Group, string> = {
  0: '😀',
  1: '👋',
  3: '🐻',
  4: '🍔',
  5: '🚗',
  6: '⚽',
  7: '💡',
  8: '❤️',
  9: '🏁',
};

const TONE_HANDS: Record<Tone, string> = {
  0: '✋',
  1: '✋🏻',
  2: '✋🏼',
  3: '✋🏽',
  4: '✋🏾',
  5: '✋🏿',
};

type Item = { emoji: string; label: string };
type Section = { key: string; title: string; items: Item[] };

/** The emoji `keys` reaches from button `from` of `buttons`: the next or previous one, or the
 *  closest in the row above or below. */
function neighbour(buttons: HTMLElement[], from: number, key: string): number {
  if (key === 'ArrowLeft') return Math.max(0, from - 1);
  if (key === 'ArrowRight') return Math.min(buttons.length - 1, from + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return buttons.length - 1;
  const here = buttons[from]!.getBoundingClientRect();
  const step = key === 'ArrowDown' ? 1 : -1;
  let row: number | null = null;
  let best = from;
  for (let i = from + step; i >= 0 && i < buttons.length; i += step) {
    const box = buttons[i]!.getBoundingClientRect();
    if (box.top === here.top) continue;
    if (row === null) row = box.top;
    if (box.top !== row) break;
    const distance = Math.abs(box.left - here.left);
    if (
      best === from ||
      distance < Math.abs(buttons[best]!.getBoundingClientRect().left - here.left)
    ) {
      best = i;
    }
  }
  return best;
}

const Grid = memo(function Grid({
  sections,
  sectionRefs,
  onPick,
  onPreview,
}: {
  sections: Section[];
  sectionRefs: RefObject<Map<string, HTMLElement>>;
  onPick: (item: Item) => void;
  onPreview: (item: Item | null) => void;
}) {
  // One tab stop for the whole grid: the emoji the arrows last reached (from the first one again
  // when the list changes: the grid's key).
  const [active, setActive] = useState(0);
  const grid = useRef<HTMLDivElement>(null);

  const items = sections.flatMap((section) => section.items);
  const itemOf = (target: EventTarget): Item | null => {
    const index = (target as HTMLElement).closest<HTMLElement>('[data-index]')?.dataset.index;
    return index === undefined ? null : (items[Number(index)] ?? null);
  };

  function onKeyDown(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      return;
    }
    const buttons = [...(grid.current?.querySelectorAll<HTMLElement>('[data-index]') ?? [])];
    const from = Number((event.target as HTMLElement).dataset.index ?? active);
    const to = neighbour(buttons, from, event.key);
    event.preventDefault();
    setActive(to);
    buttons[to]?.focus();
    buttons[to]?.scrollIntoView({ block: 'nearest' });
  }

  let index = 0;
  return (
    <div
      ref={grid}
      className={styles.scroll}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        const item = itemOf(event.target);
        if (item) onPick(item);
      }}
      onMouseOver={(event) => onPreview(itemOf(event.target))}
      onFocus={(event) => onPreview(itemOf(event.target))}
    >
      {sections.map((section) => (
        <section
          key={section.key}
          ref={(element) => {
            if (element) sectionRefs.current.set(section.key, element);
            else sectionRefs.current.delete(section.key);
          }}
          className={styles.section}
          aria-label={section.title}
        >
          <h3 className={styles.sectionTitle} aria-hidden="true">
            {section.title}
          </h3>
          <div className={styles.grid}>
            {section.items.map((item) => {
              const at = index++;
              return (
                <button
                  key={item.emoji}
                  type="button"
                  className={styles.emoji}
                  data-index={at}
                  tabIndex={at === active ? 0 : -1}
                  aria-label={item.label}
                  title={item.label}
                >
                  {item.emoji}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
});

function PickerBody({ onPick }: { onPick: (emoji: string) => void }) {
  const { t } = useTranslation();
  const [emojis, setEmojis] = useState<PickerEmoji[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [tone, setTone] = useState<Tone>(savedTone);
  const [preview, setPreview] = useState<Item | null>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    let live = true;
    loadEmojis().then(
      (list) => live && setEmojis(list),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  // Each emoji and its name, in every tone, for the recent ones and the typed ones.
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of emojis ?? []) {
      map.set(e.emoji, e.label);
      for (const skin of e.skins ?? []) map.set(skin, e.label);
    }
    return map;
  }, [emojis]);

  const sections = useMemo<Section[]>(() => {
    if (!emojis) return [];
    const item = (emoji: string): Item => ({ emoji, label: names.get(emoji) ?? emoji });
    if (query.trim()) {
      const found = search(emojis, query).map((e) => inTone(e, tone));
      const items = [...new Set([...typedEmojis(query), ...found])].map(item);
      return items.length ? [{ key: 'results', title: t('emojiPicker.results'), items }] : [];
    }
    const recent = recentEmojis();
    return [
      ...(recent.length
        ? [{ key: 'recent', title: t('emojiPicker.recent'), items: recent.map(item) }]
        : []),
      ...GROUPS.map((group) => ({
        key: `group-${group}`,
        title: t(`emojiPicker.groups.${group}`),
        items: emojis.filter((e) => e.group === group).map((e) => item(inTone(e, tone))),
      })),
    ];
  }, [emojis, names, query, tone, t]);

  const pick = useCallback(
    (item: Item) => {
      rememberEmoji(item.emoji);
      onPick(item.emoji);
    },
    [onPick],
  );

  const shown = preview ?? sections[0]?.items[0] ?? null;
  return (
    <div className={styles.body}>
      <div className={styles.head}>
        <h2 className={styles.title}>{t('emojiPicker.title')}</h2>
        <button
          type="button"
          className={styles.close}
          aria-label={t('emojiPicker.close')}
          onClick={(event) => event.currentTarget.closest('dialog')?.close()}
        >
          <Icon name="cross" size={14} />
        </button>
      </div>
      <input
        type="search"
        className={styles.search}
        // The dialog opens on the search, as a phone's emoji keyboard would.
        autoFocus
        value={query}
        placeholder={t('emojiPicker.searchPlaceholder')}
        aria-label={t('emojiPicker.search')}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          const first = sections[0]?.items[0];
          if (event.key === 'Enter' && query.trim() && first) {
            event.preventDefault();
            pick(first);
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            event.currentTarget.parentElement
              ?.querySelector<HTMLElement>('[data-index][tabindex="0"]')
              ?.focus();
          }
        }}
      />
      <nav className={styles.tabs} aria-label={t('emojiPicker.groupsLabel')}>
        {GROUPS.map((group) => (
          <button
            key={group}
            type="button"
            className={styles.tab}
            aria-label={t(`emojiPicker.groups.${group}`)}
            title={t(`emojiPicker.groups.${group}`)}
            disabled={!emojis}
            onClick={() => {
              flushSync(() => setQuery(''));
              sectionRefs.current.get(`group-${group}`)?.scrollIntoView({ block: 'start' });
            }}
          >
            {GROUP_ICONS[group]}
          </button>
        ))}
      </nav>
      {failed ? (
        <div className={styles.status} role="alert">
          <p>{t('emojiPicker.failed')}</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            {t('emojiPicker.retry')}
          </button>
        </div>
      ) : !emojis ? (
        <p className={styles.status} role="status">
          {t('emojiPicker.loading')}
        </p>
      ) : sections.length === 0 ? (
        <p className={styles.status} role="status">
          {t('emojiPicker.none')}
        </p>
      ) : (
        <Grid
          key={`${query}|${tone}`}
          sections={sections}
          sectionRefs={sectionRefs}
          onPick={pick}
          onPreview={setPreview}
        />
      )}
      <div className={styles.foot}>
        <span className={styles.preview} aria-hidden="true">
          {shown && (
            <>
              <span className={styles.previewEmoji}>{shown.emoji}</span>
              <span className={styles.previewLabel}>{shown.label}</span>
            </>
          )}
        </span>
        <div className={styles.tones} role="group" aria-label={t('emojiPicker.tone')}>
          {TONES.map((value) => (
            <button
              key={value}
              type="button"
              className={styles.tone}
              aria-pressed={tone === value}
              aria-label={t(`emojiPicker.tones.${value}`)}
              title={t(`emojiPicker.tones.${value}`)}
              onClick={() => {
                setTone(value);
                saveTone(value);
              }}
            >
              {TONE_HANDS[value]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The emoji picker of a button: `element` to render, `open` to show it; `onPick` gets the
 *  emoji chosen, and the dialog closes. */
export function useEmojiPicker(onPick: (emoji: string) => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const latest = useRef(onPick);
  useEffect(() => {
    latest.current = onPick;
  });
  const pick = useCallback((emoji: string) => {
    dialog.current?.close();
    latest.current(emoji);
  }, []);
  const { t } = useTranslation();
  return {
    open: () => {
      setOpen(true);
      dialog.current?.showModal();
    },
    element: (
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label={t('emojiPicker.title')}
        onClose={() => setOpen(false)}
        // A press on the backdrop, around the dialog, closes it.
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        {open && <PickerBody onPick={pick} />}
      </dialog>
    ),
  };
}
