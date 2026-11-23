import {
  type LessonDeck,
  type LessonRules,
  type ProjectedDeck,
  presetRules,
  projectDeck,
} from '@registro/lesson-deck';

/**
 * The presentation as the wall receives it: projected for `wall` (no notes, no hidden slides) and
 * with only the card fields its template marks `projected` (the rest is for the Regia and the
 * handout). `rules` are the presentation's own (preset, school, teacher); without them its preset.
 */
export function wallDeck(deck: LessonDeck, rules?: LessonRules): ProjectedDeck {
  const templates = (rules ?? presetRules(deck.preset)).cardTemplates;
  return projectDeck(deck, 'wall', { templates });
}
