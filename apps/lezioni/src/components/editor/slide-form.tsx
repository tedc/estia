'use client';

import type {
  CardTemplate,
  ImageRef,
  LessonRules,
  LikelyQuestion,
  PrivateNotes,
  Slide,
  SlidePause,
  SlideResource,
} from '@registro/lesson-deck';
import { useId } from 'react';
import { moveSlideImage, newImage, removeSlideImage, updateImage } from '../../editor/edit';
import { fieldId } from '../../editor/fields';
import { LightMarkdown } from '../light-markdown';
import { ImageForm } from './image-form';
import { AreaInput, CheckInput, ChoiceInput, LinesInput, NumberInput, TextInput } from './inputs';

type Change = (change: (slide: Slide) => Slide) => void;

const LETTERS = ['A', 'B', 'C'];

function emptyPause(kind: 'closed' | 'open'): SlidePause {
  return {
    kind,
    question: '',
    options: kind === 'closed' ? ['', '', ''] : [],
    correct: null,
    answer: '',
    competence: null,
  };
}

/** The fields of the card template, as the template says: short, long, a date, a choice. */
function CardFields({
  slide,
  template,
  onChange,
}: {
  slide: Slide;
  template: CardTemplate;
  onChange: Change;
}) {
  const set = (key: string, value: string) =>
    onChange((s) =>
      s.card ? { ...s, card: { ...s.card, fields: { ...s.card.fields, [key]: value } } } : s,
    );
  return (
    <div className="scrivi-grid">
      {template.fields.map((f) => {
        const id = fieldId(slide.id, `card.fields.${f.key}`);
        const value = slide.card?.fields[f.key] ?? '';
        const label = (
          <>
            {f.label}
            <span className="muted">
              {f.projected ? ' · sul muro' : ' · solo Regia e dispensa'}
            </span>
          </>
        );
        if (f.type === 'long')
          return (
            <AreaInput
              key={f.key}
              id={id}
              label={label}
              required={f.required}
              className="scrivi-wide"
              value={value}
              onChange={(v) => set(f.key, v)}
            />
          );
        if (f.type === 'choice')
          return (
            <ChoiceInput
              key={f.key}
              id={id}
              label={label}
              empty="Non detto"
              value={value || null}
              options={f.options.map((o) => [o, o] as const)}
              onChange={(v) => set(f.key, v ?? '')}
            />
          );
        return (
          <TextInput
            key={f.key}
            id={id}
            label={label}
            required={f.required}
            hint={f.type === 'date' ? 'Come la diresti: «1425 circa», «XII secolo».' : undefined}
            value={value}
            onChange={(v) => set(f.key, v)}
          />
        );
      })}
    </div>
  );
}

/** Rows of two fields (a likely question and its answer; a resource and its address). */
function PairRows<T>({
  slideId,
  path,
  legend,
  rows,
  first,
  second,
  empty,
  addLabel,
  onChange,
}: {
  slideId: string;
  path: string;
  legend: string;
  rows: T[];
  first: { label: string; get: (row: T) => string; set: (row: T, v: string) => T };
  second: { label: string; get: (row: T) => string; set: (row: T, v: string) => T; url?: boolean };
  empty: () => T;
  addLabel: string;
  onChange: (rows: T[]) => void;
}) {
  const put = (k: number, row: T) => onChange(rows.map((r, j) => (j === k ? row : r)));
  return (
    <fieldset className="scrivi-pairs">
      <legend>{legend}</legend>
      {rows.length === 0 ? <p className="muted">Nessuna voce.</p> : null}
      {rows.map((row, k) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows of a list without ids, in order.
        <div key={k} className="scrivi-pair">
          <TextInput
            id={fieldId(slideId, `${path}[${k}].first`)}
            label={`${first.label} ${k + 1}`}
            value={first.get(row)}
            onChange={(v) => put(k, first.set(row, v))}
          />
          <TextInput
            id={fieldId(slideId, `${path}[${k}].second`)}
            label={`${second.label} ${k + 1}`}
            type={second.url ? 'url' : 'text'}
            value={second.get(row)}
            onChange={(v) => put(k, second.set(row, v))}
          />
          <button
            type="button"
            className="btn small ghost"
            onClick={() => onChange(rows.filter((_, j) => j !== k))}
          >
            Togli<span className="sr-only">{` ${first.label.toLowerCase()} ${k + 1}`}</span>
          </button>
        </div>
      ))}
      <button type="button" className="btn small line" onClick={() => onChange([...rows, empty()])}>
        {addLabel}
      </button>
    </fieldset>
  );
}

function PauseForm({
  slide,
  rules,
  onChange,
}: {
  slide: Slide;
  rules: LessonRules;
  onChange: Change;
}) {
  const pause = slide.pause;
  const id = (path: string) => fieldId(slide.id, `pause.${path}`);
  const set = (patch: Partial<SlidePause>) =>
    onChange((s) => (s.pause ? { ...s, pause: { ...s.pause, ...patch } } : s));
  const radioName = useId();
  return (
    <div className="scrivi-stack">
      <ChoiceInput
        id={fieldId(slide.id, 'pause')}
        label="Pausa della slide"
        hint="Il racconto si ferma su una domanda: chiusa con tre risposte, o aperta, su carta."
        value={pause?.kind ?? null}
        empty="Nessuna pausa"
        options={[
          ['closed', 'Chiusa: tre risposte, una giusta'],
          ['open', 'Aperta: si risponde sul foglio'],
        ]}
        onChange={(kind) =>
          onChange((s) => ({
            ...s,
            pause: !kind
              ? null
              : s.pause
                ? {
                    ...s.pause,
                    kind,
                    // An open pause has no options (the check says so otherwise).
                    options:
                      kind === 'closed' ? [0, 1, 2].map((k) => s.pause?.options[k] ?? '') : [],
                    correct: kind === 'closed' ? s.pause.correct : null,
                  }
                : emptyPause(kind),
          }))
        }
      />
      {pause ? (
        <>
          <AreaInput
            id={id('question')}
            label="Domanda"
            rows={2}
            value={pause.question}
            onChange={(question) => set({ question })}
          />
          {pause.kind === 'closed' ? (
            <fieldset className="scrivi-options" id={id('options')} tabIndex={-1}>
              <legend>Risposte (segna la giusta)</legend>
              {LETTERS.map((letter, k) => (
                <div key={letter} className="scrivi-option">
                  <input
                    type="radio"
                    name={radioName}
                    id={id(`correct-${k}`)}
                    checked={pause.correct === k}
                    onChange={() => set({ correct: k })}
                  />
                  <label htmlFor={id(`correct-${k}`)} className="scrivi-option-letter">
                    {letter} giusta
                  </label>
                  <TextInput
                    id={id(`options[${k}]`)}
                    label={`Risposta ${letter}`}
                    value={pause.options[k] ?? ''}
                    onChange={(v) => {
                      const options = [0, 1, 2].map((j) =>
                        j === k ? v : (pause.options[j] ?? ''),
                      );
                      set({ options });
                    }}
                  />
                </div>
              ))}
            </fieldset>
          ) : null}
          <AreaInput
            id={id('answer')}
            label={pause.kind === 'closed' ? 'Che cosa dire dopo' : 'La risposta attesa'}
            rows={2}
            value={pause.answer}
            onChange={(answer) => set({ answer })}
          />
          {rules.competences.length ? (
            <ChoiceInput
              id={id('competence')}
              label="Competenza"
              empty="Nessuna"
              value={pause.competence}
              options={rules.competences.map((c) => [c, c] as const)}
              onChange={(competence) => set({ competence })}
            />
          ) : (
            <TextInput
              id={id('competence')}
              label="Competenza"
              value={pause.competence ?? ''}
              onChange={(v) => set({ competence: v.trim() ? v : null })}
            />
          )}
        </>
      ) : null}
    </div>
  );
}

/**
 * The form of one slide (LEZ-11): what goes on the wall (section, move, minutes, title, text, key
 * points, card, images), the notes only the teacher reads (study text with its preview, the private
 * panels with the names of the gobbo), resources and the pause. Every control has the id a check names.
 */
export function SlideForm({
  slide,
  position,
  rules,
  onChange,
}: {
  slide: Slide;
  position: number;
  rules: LessonRules;
  onChange: Change;
}) {
  const id = (path: string) => fieldId(slide.id, path);
  const template = rules.cardTemplates.find((t) => t.id === slide.card?.template) ?? null;
  const move = rules.moves.find((m) => m.id === slide.move);
  const setPrivate = (patch: Partial<PrivateNotes>) =>
    onChange((s) => ({
      ...s,
      notes: { ...s.notes, private: { ...s.notes.private, ...patch } },
    }));
  const setImage = (k: number, patch: Partial<ImageRef>) =>
    onChange((s) => ({
      ...s,
      images: s.images.map((img, j) => (j === k ? updateImage(img, patch) : img)),
    }));

  return (
    <div className="scrivi-form">
      <section aria-labelledby={`${id('head')}`} className="scrivi-part">
        <h3 id={id('head')}>Slide {position}: sul muro</h3>
        <TextInput
          id={id('title')}
          label="Titolo"
          value={slide.title}
          onChange={(title) => onChange((s) => ({ ...s, title }))}
        />
        <div className="scrivi-grid">
          <ChoiceInput
            id={id('section')}
            label="Sezione"
            value={slide.section || null}
            empty="Nessuna"
            options={rules.sections.map((s) => [s.id, s.label] as const)}
            onChange={(section) => onChange((s) => ({ ...s, section: section ?? '' }))}
          />
          <ChoiceInput
            id={id('move')}
            label="Mossa"
            hint={
              move
                ? `${move.register === 'active' ? 'La classe lavora' : 'La classe ascolta'}: ${move.hint}`
                : 'Che cosa fa la classe.'
            }
            value={slide.move}
            empty="Nessuna"
            options={rules.moves.map((m) => [m.id, m.label] as const)}
            onChange={(m) => onChange((s) => ({ ...s, move: m }))}
          />
          <NumberInput
            id={id('minutes')}
            label="Minuti"
            max={120}
            value={slide.minutes}
            onChange={(minutes) => onChange((s) => ({ ...s, minutes }))}
          />
        </div>
        <AreaInput
          id={id('text')}
          label="Testo proiettato"
          rows={4}
          hint={
            rules.limits.textMaxChars
              ? `${slide.text.length} caratteri su ${rules.limits.textMaxChars}.`
              : `${slide.text.length} caratteri.`
          }
          value={slide.text}
          onChange={(text) => onChange((s) => ({ ...s, text }))}
        />
        <LinesInput
          key={`${slide.id}-keyPoints`}
          id={id('keyPoints')}
          label="Punti chiave"
          hint="Uno per riga: sul muro sono l’elenco della slide."
          value={slide.keyPoints}
          onChange={(keyPoints) => onChange((s) => ({ ...s, keyPoints }))}
        />
        <CheckInput
          id={id('deferCaption')}
          label="Didascalia rinviata"
          hint="Il muro non scrive didascalia e autore finché non lo dici (un gioco dove il nome è la risposta)."
          checked={slide.deferCaption}
          onChange={(deferCaption) => onChange((s) => ({ ...s, deferCaption }))}
        />
      </section>

      <section aria-labelledby={id('card-head')} className="scrivi-part">
        <h3 id={id('card-head')}>Scheda</h3>
        <ChoiceInput
          id={id('card')}
          label="Modello di scheda"
          empty="Nessuna scheda"
          value={slide.card?.template ?? null}
          options={rules.cardTemplates.map((t) => [t.id, t.label] as const)}
          onChange={(tpl) =>
            onChange((s) => ({
              ...s,
              card: tpl ? { template: tpl, fields: s.card?.fields ?? {} } : null,
            }))
          }
        />
        {slide.card && template ? (
          <CardFields slide={slide} template={template} onChange={onChange} />
        ) : slide.card ? (
          <p className="muted">
            Il modello «{slide.card.template}» non è fra quelli del preset: i suoi campi restano nel
            file.
          </p>
        ) : null}
      </section>

      <section aria-labelledby={id('images-head')} className="scrivi-part">
        <h3 id={id('images-head')}>Immagini</h3>
        <p className="muted">
          La prima è l’immagine principale, le altre i dettagli dello zoom, in ordine.
        </p>
        {slide.images.map((image, k) => (
          <ImageForm
            // biome-ignore lint/suspicious/noArrayIndexKey: images have no id; the place is the image.
            key={k}
            slideId={slide.id}
            index={k}
            count={slide.images.length}
            image={image}
            onChange={(patch) => setImage(k, patch)}
            onMove={(delta) => onChange((s) => moveSlideImage(s, k, delta))}
            onRemove={() => onChange((s) => removeSlideImage(s, k))}
          />
        ))}
        <button
          type="button"
          id={id('images')}
          className="btn small line"
          onClick={() => onChange((s) => ({ ...s, images: [...s.images, newImage()] }))}
        >
          Aggiungi un’immagine
        </button>
      </section>

      <section aria-labelledby={id('notes-head')} className="scrivi-part">
        <h3 id={id('notes-head')}>Note: solo per te, mai sul muro</h3>
        <div className="scrivi-study">
          <AreaInput
            id={id('notes.study')}
            label="Testo di studio"
            rows={8}
            hint="Scritto come un libro: lo leggi in Regia e diventa la dispensa. **grassetto**, *corsivo*, «- » per un elenco, «> » per una nota."
            value={slide.notes.study}
            onChange={(study) => onChange((s) => ({ ...s, notes: { ...s.notes, study } }))}
          />
          <section className="scrivi-preview" aria-label="Anteprima del testo di studio">
            <h4>Anteprima</h4>
            {slide.notes.study.trim() ? (
              <LightMarkdown text={slide.notes.study} />
            ) : (
              <p className="muted">Il testo di studio comparirà qui come in Regia.</p>
            )}
          </section>
        </div>
        <AreaInput
          id={id('notes.private.direction')}
          label="In aula"
          hint="Come condurla: dove indicare, che cosa chiedere, il piano B."
          value={slide.notes.private.direction}
          onChange={(direction) => setPrivate({ direction })}
        />
        <AreaInput
          id={id('notes.private.spoken')}
          label="Parlato"
          hint="La slide detta a voce, come la diresti."
          value={slide.notes.private.spoken}
          onChange={(spoken) => setPrivate({ spoken })}
        />
        <TextInput
          id={id('notes.pages')}
          label="Sul libro"
          hint="Le pagine del libro di questa slide: «pagine 99-104»."
          value={slide.notes.pages}
          onChange={(pages) => onChange((s) => ({ ...s, notes: { ...s.notes, pages } }))}
        />
        <LinesInput
          key={`${slide.id}-dates`}
          id={id('notes.private.dates')}
          label="Date"
          value={slide.notes.private.dates}
          onChange={(dates) => setPrivate({ dates })}
        />
        <LinesInput
          key={`${slide.id}-further`}
          id={id('notes.private.further')}
          label="Approfondimenti"
          value={slide.notes.private.further}
          onChange={(further) => setPrivate({ further })}
        />
        <LinesInput
          key={`${slide.id}-links`}
          id={id('notes.private.links')}
          label="Collegamenti"
          value={slide.notes.private.links}
          onChange={(links) => setPrivate({ links })}
        />
        <PairRows<LikelyQuestion>
          slideId={slide.id}
          path="notes.private.questions"
          legend="Se te lo chiedono"
          rows={slide.notes.private.questions}
          first={{ label: 'Domanda', get: (r) => r.q, set: (r, q) => ({ ...r, q }) }}
          second={{ label: 'Risposta', get: (r) => r.a, set: (r, a) => ({ ...r, a }) }}
          empty={() => ({ q: '', a: '' })}
          addLabel="Aggiungi una domanda probabile"
          onChange={(questions) => setPrivate({ questions })}
        />
      </section>

      <section aria-labelledby={id('more-head')} className="scrivi-part">
        <h3 id={id('more-head')}>Agganci e risorse</h3>
        <p className="muted">
          Nel gobbo e, quando la pubblicherai, anche nella vista degli studenti.
        </p>
        <AreaInput
          id={id('today')}
          label="Il guizzo"
          hint="L’aggancio a oggi."
          rows={2}
          value={slide.today}
          onChange={(today) => onChange((s) => ({ ...s, today }))}
        />
        {rules.otherSubjects.length ? (
          <ChoiceInput
            id={id('otherSubjects')}
            label="Altre materie"
            empty="Nessuna"
            value={slide.otherSubjects || null}
            options={rules.otherSubjects.map((o) => [o, o] as const)}
            onChange={(v) => onChange((s) => ({ ...s, otherSubjects: v ?? '' }))}
          />
        ) : (
          <AreaInput
            id={id('otherSubjects')}
            label="Altre materie"
            rows={2}
            value={slide.otherSubjects}
            onChange={(otherSubjects) => onChange((s) => ({ ...s, otherSubjects }))}
          />
        )}
        <PairRows<SlideResource>
          slideId={slide.id}
          path="resources"
          legend="Da far esplorare"
          rows={slide.resources}
          first={{ label: 'Titolo', get: (r) => r.title, set: (r, title) => ({ ...r, title }) }}
          second={{
            label: 'Indirizzo',
            url: true,
            get: (r) => r.url,
            set: (r, url) => ({ ...r, url }),
          }}
          empty={() => ({ title: '', url: '' })}
          addLabel="Aggiungi una risorsa"
          onChange={(resources) => onChange((s) => ({ ...s, resources }))}
        />
      </section>

      <section aria-labelledby={id('pause-head')} className="scrivi-part">
        <h3 id={id('pause-head')}>Pausa</h3>
        <PauseForm slide={slide} rules={rules} onChange={onChange} />
      </section>
    </div>
  );
}
