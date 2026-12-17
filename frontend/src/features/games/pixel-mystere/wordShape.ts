// What the players are told of the word to find (`word_shape` in
// backend/src/sibylle/domain/minigames.py): its letters, then how many spaces, hyphens and
// apostrophes join its words, those it has only. « 9 LETTRES ET 1 ESPACE » for « la réunion »,
// « 9 LETTRES, 2 TIRETS ET 1 APOSTROPHE » for « c'est-à-dire », « 4 LETTRES » for « café ».
// Never « UN MOT DE … »: the answer may be several words (the admin, card #106).
import type { TFunction } from 'i18next';

export interface WordShape {
  letters: number;
  spaces: number;
  hyphens: number;
  apostrophes: number;
}

const MARKS = ['spaces', 'hyphens', 'apostrophes'] as const;

export function wordShape(t: TFunction<'games'>, shape: WordShape): string {
  const letters = t('pixel.shape.letters', { count: shape.letters });
  const marks = MARKS.filter((mark) => shape[mark] > 0).map((mark) =>
    t(`pixel.shape.${mark}`, { count: shape[mark] }),
  );
  const last = marks.pop();
  if (last === undefined) return letters;
  return t('pixel.shape.and', { list: [letters, ...marks].join(', '), last });
}
