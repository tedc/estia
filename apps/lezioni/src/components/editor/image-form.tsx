'use client';

import {
  type ImageRef,
  imageMayLeaveClassroom,
  LESSON_IMAGE_BASES,
  LESSON_IMAGE_LICENCES,
  LESSON_IMAGE_ORIGINS,
  LESSON_IMAGE_SOURCES,
  type LessonImageBasis,
  type LessonImageLicence,
  type LessonImageOrigin,
  type LessonImageSource,
} from '@registro/lesson-deck';
import { type ChangeEvent, useState } from 'react';
import { fieldId } from '../../editor/fields';
import { ChoiceInput, TextInput } from './inputs';

export const SOURCE_LABELS: Record<LessonImageSource, string> = {
  url: 'Indirizzo web',
  commons: 'Wikimedia Commons (nome del file)',
  embedded: 'File del computer (dentro la lezione)',
  attachment: 'Allegato del registro',
};

export const LICENCE_LABELS: Record<LessonImageLicence, string> = {
  public_domain: 'Pubblico dominio',
  cc0: 'CC0',
  cc_by: 'CC BY',
  cc_by_sa: 'CC BY-SA',
  own: 'Mia: foto o disegno di chi insegna',
  all_rights_reserved: 'Tutti i diritti riservati',
  unknown: 'Non so ancora',
};

export const BASIS_LABELS: Record<LessonImageBasis, string> = {
  licence: 'La licenza stessa',
  art70bis: 'Art. 70-bis: uso didattico, in classe',
  none: 'Nessuna, per ora',
};

export const ORIGIN_LABELS: Record<LessonImageOrigin, string> = {
  publisher_plate: 'Tavola dell’editore',
  commons: 'Wikimedia Commons',
  teacher_photo: 'Foto di chi insegna',
  web: 'Dal web',
};

const pairs = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((v) => [v, labels[v]] as const);

/** A picture from the computer goes into the file as a data URL: above this it weighs on every save. */
const EMBED_WARN_BYTES = 1_500_000;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * One image of a slide (LEZ-11): where it is (an address or a file of the computer), the caption that
 * says the subject and is the alternative text, licence, basis, origin, author, attribution and source.
 * Without a licence and a basis it is kept and saved, and it says in words «Serve per pubblicare».
 */
export function ImageForm({
  slideId,
  index,
  count,
  image,
  onChange,
  onMove,
  onRemove,
}: {
  slideId: string;
  index: number;
  count: number;
  image: ImageRef;
  onChange: (patch: Partial<ImageRef>) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  const id = (path: string) => fieldId(slideId, `images[${index}].${path}`);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const name = index === 0 ? 'Immagine principale' : `Dettaglio ${index}`;
  const mayLeave = imageMayLeaveClassroom(image);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFileNote(`«${file.name}» non è un’immagine.`);
      return;
    }
    const ref = await readAsDataUrl(file);
    onChange({ source: 'embedded', ref });
    setFileNote(
      file.size > EMBED_WARN_BYTES
        ? `«${file.name}» è dentro la lezione, ma è grande: il file della lezione pesa di più.`
        : `«${file.name}» è dentro la lezione.`,
    );
  }

  return (
    <fieldset className="scrivi-image">
      <legend>{name}</legend>
      <p className={mayLeave ? 'scrivi-image-state' : 'scrivi-image-state scrivi-needed'}>
        {mayLeave ? (
          'Licenza e base legale ci sono: può uscire dall’aula.'
        ) : (
          <>
            <strong>Serve per pubblicare:</strong> licenza e base legale. In aula si proietta lo
            stesso, la lezione si salva.
          </>
        )}
      </p>
      <div className="scrivi-grid">
        <ChoiceInput
          id={id('source')}
          label="Da dove viene il file"
          value={image.source}
          options={pairs(LESSON_IMAGE_SOURCES, SOURCE_LABELS)}
          onChange={(v) => v && onChange({ source: v })}
        />
        {image.source === 'embedded' ? (
          <div className="field">
            <label htmlFor={id('ref')}>File dal computer</label>
            <input
              id={id('ref')}
              type="file"
              accept="image/*"
              aria-describedby={`${id('ref')}-hint`}
              onChange={(e) => void pick(e)}
            />
            <span className="f-hint" id={`${id('ref')}-hint`} role="status">
              {fileNote ??
                (image.ref ? 'Un’immagine è già dentro la lezione.' : 'Nessun file scelto.')}
            </span>
          </div>
        ) : (
          <TextInput
            id={id('ref')}
            label={image.source === 'commons' ? 'Nome del file su Commons' : 'Indirizzo o allegato'}
            type={image.source === 'url' ? 'url' : 'text'}
            value={image.ref}
            onChange={(ref) => onChange({ ref })}
          />
        )}
      </div>
      <TextInput
        id={id('caption')}
        label="Didascalia: il soggetto"
        required
        hint="È anche il testo alternativo per chi non vede l’immagine."
        value={image.caption}
        onChange={(caption) => onChange({ caption })}
      />
      <div className="scrivi-grid">
        <ChoiceInput
          id={id('licence')}
          label="Licenza"
          value={image.licence}
          options={pairs(LESSON_IMAGE_LICENCES, LICENCE_LABELS)}
          onChange={(v) => v && onChange({ licence: v })}
        />
        <ChoiceInput
          id={id('basis')}
          label="Base legale dell’uso"
          value={image.basis}
          options={pairs(LESSON_IMAGE_BASES, BASIS_LABELS)}
          onChange={(v) => v && onChange({ basis: v })}
        />
        <ChoiceInput
          id={id('origin')}
          label="Origine"
          value={image.origin}
          empty="Non detta"
          options={pairs(LESSON_IMAGE_ORIGINS, ORIGIN_LABELS)}
          onChange={(origin) => onChange({ origin })}
        />
        <TextInput
          id={id('author')}
          label="Autore"
          value={image.author}
          onChange={(author) => onChange({ author })}
        />
        <TextInput
          id={id('attribution')}
          label="Attribuzione"
          hint="Come la chiede la licenza: «Sailko, CC BY 3.0»."
          value={image.attribution}
          onChange={(attribution) => onChange({ attribution })}
        />
        <TextInput
          id={id('citation')}
          label="Fonte"
          hint="Un indirizzo, o il libro con la pagina."
          value={image.citation}
          onChange={(citation) => onChange({ citation })}
        />
      </div>
      <p className="muted scrivi-picked">
        {image.pickedBy === 'teacher'
          ? 'Scelta da te: un’unione con un’altra versione non la toglie.'
          : image.pickedBy === 'agent'
            ? 'Proposta da un agente: se cambi il file diventa una tua scelta.'
            : null}
      </p>
      <div className="scrivi-actions">
        <button
          type="button"
          className="btn small line"
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          Prima
          <span className="sr-only"> ({name})</span>
        </button>
        <button
          type="button"
          className="btn small line"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          Dopo
          <span className="sr-only"> ({name})</span>
        </button>
        <button type="button" className="btn small ghost" onClick={onRemove}>
          Togli l’immagine
          <span className="sr-only"> ({name})</span>
        </button>
      </div>
    </fieldset>
  );
}
