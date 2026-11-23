import type {
  AnswerSheetRow,
  Handout,
  LessonImageLicence,
  Outline,
  ProjectedImage,
} from '@registro/lesson-deck';
import { imageAlt, imageUrl } from '../../canvas/images';
import { LightMarkdown } from '../light-markdown';

/**
 * The three sheets of «Stampa» (LEZ-13), drawn from what `packages/lesson-deck/src/print.ts` chose: the
 * drawing takes nothing away and adds nothing (the handout has no notes because `handout` gives none).
 * Plain markup, black on white, sized for A4 (`print.css`).
 */

/** The licence as the credits say it. */
export const CREDIT_LICENCE: Record<LessonImageLicence, string> = {
  public_domain: 'pubblico dominio',
  cc0: 'CC0',
  cc_by: 'CC BY',
  cc_by_sa: 'CC BY-SA',
  own: 'foto o disegno di chi insegna',
  all_rights_reserved: 'tutti i diritti riservati',
  unknown: 'licenza da verificare',
};

/** «slide 1» or «slide 1, 3 e 4», counted from 1 as the outline and the Regia count. */
export function slideList(indices: readonly number[]): string {
  const n = indices.map((i) => String(i + 1));
  if (n.length <= 1) return `slide ${n[0] ?? ''}`.trim();
  return `slide ${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}

function Figure({ image, index }: { image: ProjectedImage; index: number }) {
  const src = imageUrl(image);
  const alt = imageAlt(image, index);
  return (
    <figure className={index === 0 ? 'print-figure main' : 'print-figure'}>
      {src ? (
        // biome-ignore lint/performance/noImgElement: a static site prints the image as it is.
        <img src={src} alt={alt} />
      ) : (
        <div className="print-figure-frame">{alt}</div>
      )}
      {image.caption ? <figcaption>{image.caption}</figcaption> : null}
    </figure>
  );
}

export function HandoutSheet({ handout }: { handout: Handout }) {
  return (
    <article className="print-doc handout" aria-labelledby="handout-title">
      <header className="print-head">
        {handout.subject ? <p className="print-kicker">{handout.subject}</p> : null}
        <h2 id="handout-title">{handout.title || 'Lezione senza titolo'}</h2>
        {handout.thread ? <p className="print-thread">{handout.thread}</p> : null}
      </header>
      {handout.slides.length === 0 ? (
        <p className="print-empty">
          Nessuna slide scelta: spunta almeno una slide e aggiorna la dispensa.
        </p>
      ) : null}
      {handout.slides.map((slide) => (
        <section key={slide.id} className="handout-slide" aria-labelledby={`h-${slide.id}`}>
          <h3 id={`h-${slide.id}`}>{slide.title || `Slide ${slide.index + 1}`}</h3>
          {slide.card ? (
            <dl className="handout-card">
              {slide.card.entries.map((e) => (
                <div key={e.key}>
                  <dt>{e.label}</dt>
                  <dd>{e.text}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {slide.images.length > 0 ? (
            <div className="print-figures">
              {slide.images.map((image, k) => (
                <Figure key={`${image.source}-${image.ref}`} image={image} index={k} />
              ))}
            </div>
          ) : null}
          {slide.study.trim() ? (
            <div className="handout-study">
              <LightMarkdown text={slide.study} />
            </div>
          ) : null}
          {slide.withheld > 0 ? (
            <p className="print-withheld no-print">
              {slide.withheld === 1
                ? 'Un’immagine di questa slide non si stampa: le manca la licenza o la base legale, resta in classe.'
                : `${slide.withheld} immagini di questa slide non si stampano: manca la licenza o la base legale, restano in classe.`}
            </p>
          ) : null}
        </section>
      ))}
      <section className="handout-credits" aria-labelledby="credits-title">
        <h3 id="credits-title">Crediti delle immagini</h3>
        {handout.credits.length === 0 ? (
          <p>Nessuna immagine in questa dispensa.</p>
        ) : (
          <ol>
            {handout.credits.map((c) => (
              <li key={`${c.source}-${c.ref}`}>
                <strong>{c.caption || 'Immagine senza didascalia'}</strong> ({slideList(c.slides)})
                {[
                  c.author,
                  CREDIT_LICENCE[c.licence],
                  c.attribution,
                  c.citation ? `fonte: ${c.citation}` : '',
                ]
                  .filter(Boolean)
                  .map((part) => ` · ${part}`)
                  .join('')}
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}

export function OutlineSheet({ title, outline }: { title: string; outline: Outline }) {
  const total = `${outline.totalMinutes} minuti`;
  const missing =
    outline.withoutMinutes === 0
      ? ''
      : outline.withoutMinutes === 1
        ? ' (una slide senza minuti)'
        : ` (${outline.withoutMinutes} slide senza minuti)`;
  return (
    <article className="print-doc outline" aria-labelledby="outline-title">
      <header className="print-head">
        <p className="print-kicker">Scaletta</p>
        <h2 id="outline-title">{title || 'Lezione senza titolo'}</h2>
      </header>
      <table className="print-table">
        <caption className="sr-only">Le slide della lezione con sezione, mossa e minuti</caption>
        <thead>
          <tr>
            <th scope="col">N.</th>
            <th scope="col">Titolo</th>
            <th scope="col">Sezione</th>
            <th scope="col">Mossa</th>
            <th scope="col" className="num">
              Minuti
            </th>
          </tr>
        </thead>
        <tbody>
          {outline.rows.map((r) => (
            <tr key={r.id}>
              <td>{r.number}</td>
              <td>{r.title || '—'}</td>
              <td>{r.section || '—'}</td>
              <td>{r.move || '—'}</td>
              <td className="num">{r.minutes ?? '—'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={4}>
              Totale
            </th>
            <td className="num">
              {total}
              {missing}
            </td>
          </tr>
        </tfoot>
      </table>
    </article>
  );
}

export function AnswerSheet({ title, rows }: { title: string; rows: AnswerSheetRow[] }) {
  return (
    <article className="print-doc answers" aria-labelledby="answers-title">
      <header className="print-head">
        <p className="print-kicker">Foglio delle risposte</p>
        <h2 id="answers-title">{title || 'Lezione senza titolo'}</h2>
        <p className="answers-who">
          <span>Nome e cognome</span>
          <span className="answers-blank wide" aria-hidden="true" />
          <span>Classe</span>
          <span className="answers-blank" aria-hidden="true" />
          <span>Data</span>
          <span className="answers-blank" aria-hidden="true" />
        </p>
        <p className="answers-how">
          Le domande sono sulla lavagna. Barra una lettera, o scrivi sulle righe.
        </p>
      </header>
      {rows.length === 0 ? (
        <p className="print-empty">Questa lezione non ha pause: non c’è niente da rispondere.</p>
      ) : (
        <ol className="answers-list">
          {rows.map((r) => (
            <li key={r.number} className={`answers-row ${r.kind}`}>
              <span className="answers-number">Pausa {r.number}</span>
              {r.kind === 'closed' ? (
                <span className="answers-letters">
                  {r.letters.map((l) => (
                    <span key={l} className="answers-letter">
                      {l}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="answers-lines">
                  <span className="sr-only">{r.lines} righe per scrivere la risposta</span>
                  {Array.from({ length: r.lines }, (_, k) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: empty lines, all alike.
                    <span key={k} className="answers-line" aria-hidden="true" />
                  ))}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
