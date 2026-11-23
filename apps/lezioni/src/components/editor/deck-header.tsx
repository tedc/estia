'use client';

import {
  LESSON_DECK_KINDS,
  type LessonDeck,
  type LessonDeckKind,
  PRESETS,
} from '@registro/lesson-deck';
import { fieldId } from '../../editor/fields';
import { AreaInput, ChoiceInput, NumberInput, TextInput } from './inputs';

const KIND_LABELS: Record<LessonDeckKind, string> = {
  lesson: 'Lezione (un’ora)',
  rapid: 'Rapida (15–30 minuti, una pagina che scorre)',
};

/** The heading of the presentation (LEZ-11): what it is, for whom, its red thread, the homework. */
export function DeckHeader({
  deck,
  onChange,
}: {
  deck: LessonDeck;
  onChange: (patch: Partial<LessonDeck>) => void;
}) {
  const id = (path: string) => fieldId(null, path);
  return (
    <div className="scrivi-stack">
      <TextInput
        id={id('title')}
        label="Titolo della lezione"
        value={deck.title}
        onChange={(title) => onChange({ title })}
      />
      <div className="scrivi-grid">
        <ChoiceInput
          id={id('kind')}
          label="Tipo"
          value={deck.kind}
          options={LESSON_DECK_KINDS.map((k) => [k, KIND_LABELS[k]] as const)}
          onChange={(kind) => kind && onChange({ kind })}
        />
        <TextInput
          id={id('subject')}
          label="Materia"
          value={deck.subject ?? ''}
          onChange={(v) => onChange({ subject: v.trim() ? v : null })}
        />
        <NumberInput
          id={id('year')}
          label="Anno di corso"
          min={1}
          max={13}
          value={deck.year}
          onChange={(year) => onChange({ year })}
        />
        <ChoiceInput
          id={id('preset')}
          label="Preset delle regole"
          hint="Le sezioni, le mosse e i consigli di «Da sistemare»."
          value={deck.preset}
          options={PRESETS.map((p) => [p.id, p.label] as const)}
          onChange={(preset) => preset && onChange({ preset })}
        />
      </div>
      <TextInput
        id={id('thread')}
        label="Filo rosso"
        hint="La tesi dell’ora in una frase: la Regia la richiama sull’ultima slide."
        value={deck.thread}
        onChange={(thread) => onChange({ thread })}
      />
      <AreaInput
        id={id('summary')}
        label="Sommario"
        rows={2}
        value={deck.summary}
        onChange={(summary) => onChange({ summary })}
      />
      <AreaInput
        id={id('homework')}
        label="Compiti"
        rows={2}
        hint="Una frase tua: la Regia te la ricorda prima di congedarli."
        value={deck.homework}
        onChange={(homework) => onChange({ homework })}
      />
    </div>
  );
}
