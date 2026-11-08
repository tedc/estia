'use client';

import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import {
  type ScrutinyMinutesSettings,
  ScrutinyMinutesSettingsViewSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

type Labels = ScrutinyMinutesSettings['labels'];

const PLACEHOLDERS = [
  ['{className}', 'la classe'],
  ['{schoolYear}', 'l’anno scolastico'],
  ['{periodName}', 'il periodo dello scrutinio'],
  ['{date}', 'la data della bozza'],
  ['{students}', 'l’elenco degli studenti con l’esito (obbligatorio)'],
] as const;

const LABELS: readonly (readonly [keyof Labels, string])[] = [
  ['admitted', 'Ammesso'],
  ['not_admitted', 'Non ammesso'],
  ['suspended_judgement', 'Giudizio sospeso'],
  ['year_not_valid', 'Anno non valido per le assenze'],
  ['undecided', 'Esito non ancora deliberato'],
  ['debts', 'Prima dell’elenco delle carenze'],
];

/**
 * The school's model of the minutes of a scrutinio: the text with its placeholders and the words
 * of each outcome. The outcomes are of the law; how the minutes word them is the school's
 * document. The register keeps its suggestion to go back to.
 */
export function MinutesModelBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/scrutiny-minutes-settings', { schema: ScrutinyMinutesSettingsViewSchema }),
    [call],
  );
  const [model, setModel] = useState<ScrutinyMinutesSettings | null>(null);
  useEffect(
    () => setModel(data ? { template: data.template, labels: { ...data.labels } } : null),
    [data],
  );
  const edit = can.presidenza;
  const isDefault =
    Boolean(data && model) &&
    model?.template === data?.defaults.template &&
    LABELS.every(([k]) => model?.labels[k] === data?.defaults.labels[k]);

  async function save() {
    if (!model) return;
    const ok = await toast.run(
      () => call('/school/scrutiny-minutes-settings', { method: 'POST', body: model }),
      'Modello del verbale salvato',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Verbale dello scrutinio"
      hint="La bozza che il registro prepara; il consiglio la corregge e la approva"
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
          <label className="field">
            Testo del verbale
            <textarea
              name="template"
              rows={8}
              maxLength={10000}
              required
              readOnly={!edit}
              aria-describedby="minutes-placeholders"
              value={model.template}
              onChange={(e) => setModel({ ...model, template: e.target.value })}
            />
          </label>
          <div id="minutes-placeholders" className="label">
            Il registro sostituisce:
            <ul className="plain">
              {PLACEHOLDERS.map(([p, what]) => (
                <li key={p}>
                  <code>{p}</code> con {what}
                </li>
              ))}
            </ul>
          </div>
          <fieldset className="form">
            <legend>Le parole degli esiti</legend>
            <div className="form-row">
              {LABELS.map(([key, label]) => (
                <label key={key} className="field">
                  {label}
                  <input
                    name={key}
                    maxLength={120}
                    required
                    readOnly={!edit}
                    value={model.labels[key]}
                    onChange={(e) =>
                      setModel({ ...model, labels: { ...model.labels, [key]: e.target.value } })
                    }
                  />
                </label>
              ))}
            </div>
          </fieldset>
          {edit ? (
            <div className="form-row">
              <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
                Salva il modello
              </button>
              <button
                type="button"
                className="btn small ghost"
                style={{ width: 'fit-content' }}
                disabled={isDefault}
                onClick={() =>
                  setModel({
                    template: data.defaults.template,
                    labels: { ...data.defaults.labels },
                  })
                }
              >
                <ArrowCounterClockwiseIcon size={14} aria-hidden="true" /> Torna al modello del
                registro
              </button>
            </div>
          ) : null}
        </form>
      )}
    </Block>
  );
}
