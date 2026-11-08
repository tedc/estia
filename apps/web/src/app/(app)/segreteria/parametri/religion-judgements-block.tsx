'use client';

import {
  ArrowCounterClockwiseIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { ReligionJudgementSettingsViewSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const MAX_VOICES = 12;

/**
 * The scale of the judgements of Catholic religion and of the alternative activity (SCR-2): a
 * criterion of the collegio docenti, from the lowest voice. The teachers pick one of these in the
 * scrutinio; the register keeps its suggestion to go back to.
 */
export function ReligionJudgementsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/religion-judgement-settings', { schema: ReligionJudgementSettingsViewSchema }),
    [call],
  );
  const [scale, setScale] = useState<string[] | null>(null);
  useEffect(() => setScale(data ? [...data.scale] : null), [data]);
  const edit = can.presidenza;
  const isDefault =
    Boolean(data && scale) &&
    scale?.length === data?.defaults.scale.length &&
    scale?.every((v, i) => v === data?.defaults.scale[i]);

  function move(from: number, to: number) {
    if (!scale || to < 0 || to >= scale.length) return;
    const next = [...scale];
    const [voice] = next.splice(from, 1);
    next.splice(to, 0, voice as string);
    setScale(next);
  }

  async function save() {
    if (!scale) return;
    const ok = await toast.run(
      () =>
        call('/school/religion-judgement-settings', {
          method: 'POST',
          body: { scale: scale.map((v) => v.trim()).filter(Boolean) },
        }),
      'Scala dei giudizi salvata',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Giudizi di religione e attività alternativa"
      hint="Al posto del voto, nello scrutinio: dal giudizio più basso al più alto"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!scale || !data ? (
        <Loading rows={3} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset className="form">
            <legend>Scala dei giudizi, dal più basso</legend>
            <ol className="plain">
              {scale.map((voice, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the voices are edited in place
                <li key={i} className="form-row" style={{ alignItems: 'end' }}>
                  <label className="field">
                    Giudizio {i + 1}
                    <input
                      name={`voice-${i}`}
                      maxLength={40}
                      required
                      readOnly={!edit}
                      value={voice}
                      onChange={(e) =>
                        setScale(scale.map((v, j) => (j === i ? e.target.value : v)))
                      }
                    />
                  </label>
                  {edit ? (
                    <div className="actions">
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Sposta su: ${voice || `giudizio ${i + 1}`}`}
                        disabled={i === 0}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUpIcon size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Sposta giù: ${voice || `giudizio ${i + 1}`}`}
                        disabled={i === scale.length - 1}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDownIcon size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Togli: ${voice || `giudizio ${i + 1}`}`}
                        disabled={scale.length <= 2}
                        onClick={() => setScale(scale.filter((_, j) => j !== i))}
                      >
                        <TrashIcon size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          </fieldset>
          <p className="label">
            I giudizi già scritti negli scrutini restano come sono; i nuovi si scelgono da questa
            scala. Servono almeno due giudizi, tutti diversi.
          </p>
          {edit ? (
            <div className="form-row">
              <button
                type="button"
                className="btn small line"
                style={{ width: 'fit-content' }}
                disabled={scale.length >= MAX_VOICES}
                onClick={() => setScale([...scale, ''])}
              >
                <PlusIcon size={14} aria-hidden="true" /> Aggiungi un giudizio
              </button>
              <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
                Salva la scala
              </button>
              <button
                type="button"
                className="btn small ghost"
                style={{ width: 'fit-content' }}
                disabled={isDefault}
                onClick={() => setScale([...data.defaults.scale])}
              >
                <ArrowCounterClockwiseIcon size={14} aria-hidden="true" /> Torna alla scala del
                registro
              </button>
            </div>
          ) : null}
        </form>
      )}
    </Block>
  );
}
