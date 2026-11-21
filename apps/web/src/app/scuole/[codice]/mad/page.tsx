'use client';

import { EnvelopeSimpleIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { type PublicMadForm, PublicMadFormSchema, SubmittedMadSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { ErrorNote, Loading } from '@/components/ui';
import { api, messageOf } from '@/lib/api';
import { parseTypedDate } from '@/lib/date-input';
import { formatInstant, plural } from '@/lib/format';

/**
 * The public form of the messe a disposizione (PERS-10), for everyone, without signing in: the
 * person writes data, classi di concorso or profiles, titles, attaches the curriculum, reads the
 * school's privacy notice; the e-mail brings the link to confirm, which gives the protocol number.
 */
export default function PublicMadPage() {
  const { codice } = useParams<{ codice: string }>();
  const path = `/public/schools/${encodeURIComponent(codice)}/mad`;
  const [form, setForm] = useState<PublicMadForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [declaration, setDeclaration] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  // What is missing, said next to the box or the field (WCAG 3.3.1, 3.3.2).
  const [unchecked, setUnchecked] = useState({ declaration: false, privacy: false });
  const [birthError, setBirthError] = useState<string | null>(null);
  const declarationRef = useRef<HTMLInputElement>(null);
  const privacyRef = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState<{ email: string; confirmBy: string } | null>(null);
  // The offer is sent but its curriculum is not attached yet: only the upload is tried again,
  // with the same key, so a failed upload never makes a second offer.
  const [unattached, setUnattached] = useState<{
    id: string;
    uploadKey: string;
    email: string;
    confirmBy: string;
    cv: File;
  } | null>(null);

  useEffect(() => {
    api(path, { schema: PublicMadFormSchema })
      .then(setForm)
      .catch((e: unknown) => setError(messageOf(e)));
  }, [path]);

  /** Attaches the curriculum to the offer already sent; true when it is attached. */
  async function attach(offer: { id: string; uploadKey: string }, cv: File): Promise<boolean> {
    try {
      await api(
        `${path}/${offer.id}/curriculum?key=${offer.uploadKey}&filename=${encodeURIComponent(cv.name)}`,
        { method: 'POST', file: cv },
      );
      return true;
    } catch (err) {
      setProblem(`La messa a disposizione è inviata, ma il curriculum no: ${messageOf(err)}`);
      return false;
    }
  }

  async function retryAttach(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!unattached) return;
    const file = new FormData(e.currentTarget).get('curriculum');
    const cv = file instanceof File && file.size > 0 ? file : unattached.cv;
    if (form && cv.size > form.maxCurriculumBytes) {
      setProblem('Il curriculum è troppo grande: riducilo e riprova.');
      return;
    }
    setProblem(null);
    setSending(true);
    if (await attach(unattached, cv)) {
      setSent({ email: unattached.email, confirmBy: unattached.confirmBy });
      setUnattached(null);
    }
    setSending(false);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form) return;
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const birthDate = text('birthDate') ? parseTypedDate(text('birthDate')) : null;
    if (text('birthDate') && !birthDate) {
      setBirthError('Scrivi la data come giorno/mese/anno, per esempio 14/03/1990.');
      formEl.querySelector<HTMLInputElement>('[name="birthDate"]')?.focus();
      return;
    }
    if (!declaration || !privacy) {
      setUnchecked({ declaration: !declaration, privacy: !privacy });
      (declaration ? privacyRef : declarationRef).current?.focus();
      return;
    }
    const file = f.get('curriculum');
    const cv = file instanceof File && file.size > 0 ? file : null;
    if (form.curriculumRequired && !cv) {
      setProblem('Allega il curriculum: la scuola lo chiede.');
      return;
    }
    if (cv && cv.size > form.maxCurriculumBytes) {
      setProblem('Il curriculum è troppo grande: riducilo e riprova.');
      return;
    }
    if (cv && !/\.(pdf|docx|odt)$/i.test(cv.name)) {
      setProblem('Il curriculum va in PDF, Word (.docx) o OpenDocument (.odt).');
      return;
    }
    setProblem(null);
    setSending(true);
    try {
      const submitted = await api(path, {
        method: 'POST',
        schema: SubmittedMadSchema,
        body: {
          familyName: text('familyName'),
          givenName: text('givenName'),
          taxCode: text('taxCode'),
          birthDate,
          email: text('email'),
          phone: text('phone') || null,
          posts: text('posts')
            .split(/[,;\n]+/)
            .map((p) => p.trim())
            .filter(Boolean),
          qualifications: text('qualifications'),
          experience: text('experience') || null,
          declarationAccepted: declaration,
          privacyAccepted: privacy,
          website: text('website'),
        },
      });
      if (cv && !(await attach(submitted, cv))) {
        setUnattached({ ...submitted, email: text('email'), cv });
        return;
      }
      setSent({ email: text('email'), confirmBy: submitted.confirmBy });
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="main" id="contenuto" style={{ maxWidth: 820, margin: '0 auto' }}>
      <header>
        <div className="crumbs">
          {form ? form.school.name : 'Scuola'} ·{' '}
          <Link href={`/scuole/${codice}/albo`}>Albo online</Link>
        </div>
        <div className="head">
          <div>
            <h1 className="title">Messa a disposizione</h1>
            <p className="subtitle">
              {form
                ? `Per chi vuole fare supplenze a ${form.school.name} senza essere in graduatoria`
                : 'Disponibilità per le supplenze'}
            </p>
          </div>
        </div>
      </header>
      {error ? (
        <ErrorNote error={error} />
      ) : !form ? (
        <Loading />
      ) : !form.open ? (
        <p className="empty">
          La scuola in questo momento non riceve messe a disposizione da questa pagina. Riprova più
          avanti o scrivi alla scuola.
        </p>
      ) : sent ? (
        <div className="callout" role="status" style={{ marginTop: 20 }}>
          <EnvelopeSimpleIcon size={22} aria-hidden="true" />
          <div>
            <strong>Ora conferma dalla tua email.</strong> Abbiamo scritto a {sent.email}: apri il
            collegamento entro {formatInstant(sent.confirmBy)}. Con la conferma ricevi il numero di
            protocollo; senza, i dati sono cancellati.
          </div>
        </div>
      ) : unattached ? (
        <form className="form" method="post" style={{ marginTop: 20 }} onSubmit={retryAttach}>
          {problem ? (
            <p className="callout" role="alert">
              {problem}
            </p>
          ) : null}
          <label className="field">
            Un altro file, se serve (altrimenti riprovo con {unattached.cv.name})
            <input name="curriculum" type="file" accept=".pdf,.docx,.odt,application/pdf" />
          </label>
          <button
            type="submit"
            className="btn accent"
            style={{ width: 'fit-content' }}
            disabled={sending}
          >
            {sending ? 'Invio in corso…' : 'Riprova ad allegare il curriculum'}
          </button>
        </form>
      ) : (
        <form className="form" method="post" style={{ marginTop: 20 }} onSubmit={submit}>
          <fieldset className="field">
            <legend>Chi sei</legend>
            <div className="form-row">
              <label className="field">
                Cognome
                <input name="familyName" required maxLength={100} autoComplete="family-name" />
              </label>
              <label className="field">
                Nome
                <input name="givenName" required maxLength={100} autoComplete="given-name" />
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                Codice fiscale
                <input
                  name="taxCode"
                  required
                  minLength={16}
                  maxLength={16}
                  autoCapitalize="characters"
                  spellCheck={false}
                />
              </label>
              {/* A text field, so that the browser can fill it in (`bday`, WCAG 1.3.5). */}
              <label className="field">
                {form.birthDateRequired ? 'Data di nascita' : 'Data di nascita (facoltativa)'}
                <input
                  name="birthDate"
                  required={form.birthDateRequired}
                  autoComplete="bday"
                  inputMode="numeric"
                  placeholder="gg/mm/aaaa"
                  maxLength={10}
                  aria-invalid={birthError ? true : undefined}
                  aria-describedby={birthError ? 'mad-birth-error' : 'mad-birth-hint'}
                  onInput={() => setBirthError(null)}
                />
                {birthError ? (
                  <span id="mad-birth-error" className="f-error" aria-hidden="true">
                    {birthError}
                  </span>
                ) : (
                  <span id="mad-birth-hint" className="f-hint" aria-hidden="true">
                    Per esempio 14/03/1990
                  </span>
                )}
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                Email (qui arriva il collegamento per confermare)
                <input name="email" type="email" required maxLength={200} autoComplete="email" />
              </label>
              <label className="field">
                {form.phoneRequired ? 'Telefono' : 'Telefono (facoltativo)'}
                <input
                  name="phone"
                  type="tel"
                  required={form.phoneRequired}
                  maxLength={30}
                  autoComplete="tel"
                />
              </label>
            </div>
          </fieldset>
          <fieldset className="field">
            <legend>Per che cosa</legend>
            <label className="field">
              Classi di concorso o profili, separati da virgole
              <input
                name="posts"
                required
                placeholder="A-12, ADSS, CS"
                spellCheck={false}
                aria-describedby="mad-posts-example"
              />
            </label>
            <p className="label" id="mad-posts-example">
              Per esempio A-12 (lettere), ADSS (sostegno), AA (assistente amministrativo), CS
              (collaboratore scolastico).
            </p>
            <label className="field">
              Titoli (laurea, abilitazioni, certificazioni)
              <textarea name="qualifications" required minLength={3} maxLength={4000} rows={4} />
            </label>
            <label className="field">
              Servizio già svolto e altre note (facoltativo)
              <textarea name="experience" maxLength={4000} rows={3} />
            </label>
            <label className="field">
              {form.curriculumRequired ? 'Curriculum' : 'Curriculum (facoltativo)'}, in PDF, Word o
              OpenDocument, fino a {Math.round(form.maxCurriculumBytes / 1_048_576)} MB
              <input
                name="curriculum"
                type="file"
                required={form.curriculumRequired}
                accept=".pdf,.docx,.odt,application/pdf"
              />
            </label>
          </fieldset>
          {/* A field for robots only: people never see it nor reach it with the keyboard. */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px' }}>
            <label>
              Sito web
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <fieldset className="field">
            <legend>Dichiarazione e privacy</legend>
            <p className="doc">{form.declaration}</p>
            <Checkbox
              checked={declaration}
              onChange={(v) => {
                setDeclaration(v);
                if (v) setUnchecked((u) => ({ ...u, declaration: false }));
              }}
              inputRef={declarationRef}
              error={
                unchecked.declaration
                  ? 'Spunta «Lo dichiaro»: senza la dichiarazione la scuola non può riceverla.'
                  : null
              }
            >
              Lo dichiaro
            </Checkbox>
            <details>
              <summary>Informativa sul trattamento dei dati personali</summary>
              <p className="doc">{form.privacyNotice}</p>
            </details>
            <p className="label">
              La scuola conserva la messa a disposizione per{' '}
              {plural(form.retentionMonths, 'mese', 'mesi')} dalla conferma, poi cancella i dati.
              Una nuova messa a disposizione sostituisce la precedente.
            </p>
            <Checkbox
              checked={privacy}
              onChange={(v) => {
                setPrivacy(v);
                if (v) setUnchecked((u) => ({ ...u, privacy: false }));
              }}
              inputRef={privacyRef}
              error={
                unchecked.privacy
                  ? 'Spunta «Ho letto l’informativa sulla privacy» dopo averla letta.'
                  : null
              }
            >
              Ho letto l’informativa sulla privacy
            </Checkbox>
          </fieldset>
          {problem ? (
            <p className="callout" role="alert">
              {problem}
            </p>
          ) : null}
          <button
            type="submit"
            className="btn accent"
            style={{ width: 'fit-content' }}
            // Always active: what is missing is said next to it, not by a dead button.
            disabled={sending}
          >
            <PaperPlaneTiltIcon size={16} aria-hidden="true" />{' '}
            {sending ? 'Invio in corso…' : 'Invia la messa a disposizione'}
          </button>
        </form>
      )}
    </main>
  );
}
