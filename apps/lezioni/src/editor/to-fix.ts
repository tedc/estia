import {
  checkDeck,
  type DeckCheck,
  type LessonCheckSeverity,
  type LessonDeck,
  type LessonRules,
} from '@registro/lesson-deck';

/**
 * «Da sistemare» (LEZ-11): the checks of `checkDeck`, the ones that stop publishing first, each said in
 * words («Serve per pubblicare», «Consiglio»): never only a colour. Nothing here blocks saving.
 */

export const SEVERITY_WORDS: Record<LessonCheckSeverity, string> = {
  needed_to_publish: 'Serve per pubblicare',
  advice: 'Consiglio',
};

export interface ToFix {
  items: DeckCheck[];
  needed: number;
  advice: number;
  /** For the status line: «Da sistemare: 2 servono per pubblicare, 5 consigli.» */
  summary: string;
}

export function toFix(deck: LessonDeck, rules: LessonRules): ToFix {
  const all = checkDeck(deck, rules);
  const needed = all.filter((c) => c.severity === 'needed_to_publish');
  const advice = all.filter((c) => c.severity === 'advice');
  const parts: string[] = [];
  if (needed.length)
    parts.push(`${needed.length} ${needed.length === 1 ? 'serve' : 'servono'} per pubblicare`);
  if (advice.length)
    parts.push(`${advice.length} ${advice.length === 1 ? 'consiglio' : 'consigli'}`);
  return {
    items: [...needed, ...advice],
    needed: needed.length,
    advice: advice.length,
    summary: parts.length ? `Da sistemare: ${parts.join(', ')}.` : 'Niente da sistemare.',
  };
}
