'use client';

import { ArrowCounterClockwiseIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import {
  type StaffCertificateSettings,
  StaffCertificateSettingsViewSchema,
} from '@registro/contracts';
import { useEffect, useRef, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Form = StaffCertificateSettings['defaultForm'];
type Signer = StaffCertificateSettings['signer'];

const PLACEHOLDERS = [
  ['{name}', 'il nome della persona'],
  ['{qualification}', 'la qualifica in vigore'],
  ['{employment}', 'il rapporto di lavoro'],
  ['{competitionClass}', 'la classe di concorso'],
  ['{serviceStart}', 'il primo giorno di servizio nella scuola'],
  ['{weeklyHours}', 'le ore settimanali'],
  ['{school}', 'il nome della scuola'],
  ['{date}', 'la data del rilascio'],
] as const;

/**
 * Certificates and declarations of the personnel (PERS-11): the school chooses whether they are
 * digital acts or paper, who signs, the words under a digital one, whether the hours are printed,
 * the class of the titolario and its models of declarations. Changed by the presidenza; a
 * certificate already issued keeps what it printed.
 */
export function StaffCertificatesSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/staff-certificate-settings', { schema: StaffCertificateSettingsViewSchema }),
    [call],
  );
  const [model, setModel] = useState<StaffCertificateSettings | null>(null);
  // A stable key for each model while its key and title are being typed.
  const [uids, setUids] = useState<number[]>([]);
  const nextUid = useRef(0);
  const fresh = (n: number) => Array.from({ length: n }, () => nextUid.current++);
  useEffect(() => {
    if (!data) return setModel(null);
    const { defaults: _defaults, ...settings } = data;
    setModel({ ...settings, templates: settings.templates.map((t) => ({ ...t })) });
    setUids(Array.from({ length: settings.templates.length }, () => nextUid.current++));
  }, [data]);
  const edit = can.presidenza;

  async function save() {
    if (!model) return;
    const ok = await toast.run(
      () => call('/school/staff-certificate-settings', { method: 'POST', body: model }),
      'Scelte sui certificati salvate',
    );
    if (ok) void reload();
  }

  const setTemplate = (i: number, patch: Partial<StaffCertificateSettings['templates'][number]>) =>
    model &&
    setModel({
      ...model,
      templates: model.templates.map((t, j) => (j === i ? { ...t, ...patch } : t)),
    });

  return (
    <Block
      title="Certificati e dichiarazioni del personale"
      hint="Quelli già rilasciati restano come sono stati stampati"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!model || !data ? (
        <Loading rows={4} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="form-row">
            <SelectField<Form>
              label="Forma dei certificati"
              name="defaultForm"
              disabled={!edit}
              value={model.defaultForm}
              onChange={(defaultForm) => setModel({ ...model, defaultForm })}
              options={[
                ['digital', 'Documento informatico, mandato alla persona'],
                ['paper', 'Su carta, stampato e firmato a mano'],
              ]}
            />
            <SelectField<Signer>
              label="Chi firma"
              name="signer"
              disabled={!edit}
              value={model.signer}
              onChange={(signer) => setModel({ ...model, signer })}
              options={[
                ['principal', 'Il dirigente scolastico'],
                ['dsga', 'Il DSGA'],
              ]}
            />
          </div>
          <Checkbox
            checked={model.otherFormAllowed}
            onChange={(otherFormAllowed) => setModel({ ...model, otherFormAllowed })}
            disabled={!edit}
          >
            La segreteria può rilasciarne uno anche nell’altra forma
          </Checkbox>
          <Checkbox
            checked={model.includeHours}
            onChange={(includeHours) => setModel({ ...model, includeHours })}
            disabled={!edit}
          >
            Il certificato di servizio riporta le ore settimanali e il part time
          </Checkbox>
          <label className="field">
            Al posto della firma, sul documento informatico
            <input
              name="digitalSignatureNote"
              maxLength={300}
              readOnly={!edit}
              value={model.digitalSignatureNote}
              onChange={(e) => setModel({ ...model, digitalSignatureNote: e.target.value })}
            />
          </label>
          <p className="label">
            Il registro non firma digitalmente: se la scuola firma con un suo strumento, scrivilo
            qui. Su carta resta lo spazio per la firma a mano.
          </p>
          <label className="field">
            Classe del titolario
            <input
              name="classCode"
              maxLength={8}
              readOnly={!edit}
              value={model.classCode}
              onChange={(e) => setModel({ ...model, classCode: e.target.value.trim() })}
            />
          </label>
          <fieldset className="form">
            <legend>Modelli di dichiarazione</legend>
            {model.templates.length === 0 ? (
              <p className="empty">Nessun modello: la segreteria scrive ogni volta il testo.</p>
            ) : null}
            {model.templates.map((t, i) => (
              <div key={uids[i] ?? t.key} className="card" style={{ padding: 12 }}>
                <div className="form-row">
                  <label className="field">
                    Titolo
                    <input
                      required
                      minLength={3}
                      maxLength={120}
                      readOnly={!edit}
                      value={t.title}
                      onChange={(e) => setTemplate(i, { title: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Chiave
                    <input
                      required
                      pattern="[a-z0-9_]{2,40}"
                      readOnly={!edit}
                      value={t.key}
                      onChange={(e) => setTemplate(i, { key: e.target.value })}
                    />
                  </label>
                </div>
                <label className="field">
                  Testo
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    maxLength={5000}
                    readOnly={!edit}
                    aria-describedby="certificate-placeholders"
                    value={t.body}
                    onChange={(e) => setTemplate(i, { body: e.target.value })}
                  />
                </label>
                {edit ? (
                  <button
                    type="button"
                    className="btn small ghost"
                    style={{ width: 'fit-content' }}
                    onClick={() => {
                      setModel({ ...model, templates: model.templates.filter((_, j) => j !== i) });
                      setUids(uids.filter((_, j) => j !== i));
                    }}
                  >
                    <TrashIcon size={14} aria-hidden="true" /> Togli il modello «{t.title}»
                  </button>
                ) : null}
              </div>
            ))}
            <div id="certificate-placeholders" className="label">
              Il registro sostituisce:
              <ul className="plain">
                {PLACEHOLDERS.map(([p, what]) => (
                  <li key={p}>
                    <code>{p}</code> con {what}
                  </li>
                ))}
              </ul>
            </div>
          </fieldset>
          {edit ? (
            <div className="form-row">
              <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
                Salva
              </button>
              <button
                type="button"
                className="btn small ghost"
                style={{ width: 'fit-content' }}
                disabled={model.templates.length >= 30}
                onClick={() => {
                  setUids([...uids, ...fresh(1)]);
                  setModel({
                    ...model,
                    templates: [
                      ...model.templates,
                      {
                        key: `modello_${model.templates.length + 1}`,
                        title: 'Nuova dichiarazione',
                        body: 'Si dichiara che {name}, in servizio presso {school},',
                      },
                    ],
                  });
                }}
              >
                <PlusIcon size={14} aria-hidden="true" /> Aggiungi un modello
              </button>
              <button
                type="button"
                className="btn small ghost"
                style={{ width: 'fit-content' }}
                onClick={() => {
                  setUids(fresh(data.defaults.templates.length));
                  setModel({
                    ...data.defaults,
                    templates: data.defaults.templates.map((t) => ({ ...t })),
                  });
                }}
              >
                <ArrowCounterClockwiseIcon size={14} aria-hidden="true" /> Torna alle scelte del
                registro
              </button>
            </div>
          ) : null}
        </form>
      )}
    </Block>
  );
}
