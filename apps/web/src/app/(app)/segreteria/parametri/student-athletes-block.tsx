'use client';

import { ArrowCounterClockwiseIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { StudentAthleteSettingsViewSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { JUSTIFICATION_MOTIVE_LABELS } from '@/lib/format';

const MAX_LEVELS = 20;
const MOTIVES = ['sport_competition', 'sport_training'] as const;

/**
 * Student-athletes of high level (PLAN-8): the sporting levels the school accepts (from the note
 * of the Ministry of the year), whether the sporting motive of a justification is only for
 * recognised student-athletes, and for which motives the derogation is proposed to the teacher.
 */
export function StudentAthletesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/student-athlete-settings', { schema: StudentAthleteSettingsViewSchema }),
    [call],
  );
  const [levels, setLevels] = useState<string[] | null>(null);
  const [requiresAthlete, setRequiresAthlete] = useState(true);
  const [motives, setMotives] = useState<string[]>([]);
  useEffect(() => {
    if (!data) return;
    setLevels([...data.sportLevels]);
    setRequiresAthlete(data.sportMotiveRequiresAthlete);
    setMotives([...data.derogationMotives]);
  }, [data]);
  const edit = can.presidenza;
  const isDefault =
    Boolean(data && levels) &&
    levels?.length === data?.defaults.sportLevels.length &&
    levels?.every((v, i) => v === data?.defaults.sportLevels[i]);

  async function save() {
    if (!levels) return;
    const ok = await toast.run(
      () =>
        call('/school/student-athlete-settings', {
          method: 'POST',
          body: {
            sportLevels: levels.map((v) => v.trim()).filter(Boolean),
            sportMotiveRequiresAthlete: requiresAthlete,
            derogationMotives: MOTIVES.filter((m) => motives.includes(m)),
          },
        }),
      'Scelte sugli studenti-atleti salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Studenti-atleti di alto livello"
      hint="Livelli sportivi della nota del Ministero, motivo sportivo, deroghe"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!levels || !data ? (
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
            <legend>Livelli sportivi riconosciuti dalla scuola</legend>
            <ol className="plain">
              {levels.map((level, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the levels are edited in place
                <li key={i} className="form-row" style={{ alignItems: 'end' }}>
                  <label className="field" style={{ flex: 1 }}>
                    Livello {i + 1}
                    <input
                      name={`level-${i}`}
                      maxLength={200}
                      required
                      readOnly={!edit}
                      value={level}
                      onChange={(e) =>
                        setLevels(levels.map((v, j) => (j === i ? e.target.value : v)))
                      }
                    />
                  </label>
                  {edit ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      aria-label={`Togli: ${level || `livello ${i + 1}`}`}
                      disabled={levels.length <= 1}
                      onClick={() => setLevels(levels.filter((_, j) => j !== i))}
                    >
                      <TrashIcon size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ol>
          </fieldset>
          <p className="label">
            I requisiti cambiano con la nota del Ministero di ogni anno: verificali con la nota in
            vigore. I riconoscimenti già registrati tengono il loro livello.
          </p>
          <Checkbox checked={requiresAthlete} onChange={setRequiresAthlete} disabled={!edit}>
            Il motivo sportivo della giustificazione è solo per gli studenti-atleti riconosciuti
          </Checkbox>
          <fieldset className="form">
            <legend>Proponi la deroga al coordinatore per</legend>
            {MOTIVES.map((m) => (
              <Checkbox
                key={m}
                checked={motives.includes(m)}
                disabled={!edit}
                onChange={(on) => setMotives(on ? [...motives, m] : motives.filter((x) => x !== m))}
              >
                {JUSTIFICATION_MOTIVE_LABELS[m]}
              </Checkbox>
            ))}
          </fieldset>
          <p className="label">
            Le deroghe al limite delle assenze le delibera il collegio docenti: qui si sceglie solo
            quando proporla; la riconosce il coordinatore o la presidenza.
          </p>
          {edit ? (
            <div className="form-row">
              <button
                type="button"
                className="btn small line"
                style={{ width: 'fit-content' }}
                disabled={levels.length >= MAX_LEVELS}
                onClick={() => setLevels([...levels, ''])}
              >
                <PlusIcon size={14} aria-hidden="true" /> Aggiungi un livello
              </button>
              <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
                Salva
              </button>
              <button
                type="button"
                className="btn small ghost"
                style={{ width: 'fit-content' }}
                disabled={isDefault}
                onClick={() => setLevels([...data.defaults.sportLevels])}
              >
                <ArrowCounterClockwiseIcon size={14} aria-hidden="true" /> Torna ai livelli del
                registro
              </button>
            </div>
          ) : null}
        </form>
      )}
    </Block>
  );
}
