'use client';

import { SubjectAbsenceSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * How the absences in the lessons of a subject count (REG-9): the hours a teacher sees «nelle mie
 * ore», on the names of the roll call and of the grades, and in the pagella. The presidenza
 * decides when a lesson missed in part becomes a whole lesson missed.
 */
export function SubjectAbsencesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/subject-absence-settings', { schema: SubjectAbsenceSettingsSchema }),
    [call],
  );
  const [mode, setMode] = useState<'minutes' | 'threshold'>('minutes');
  const [from, setFrom] = useState('15');
  const [shortCounts, setShortCounts] = useState(true);
  const [report, setReport] = useState(true);
  useEffect(() => {
    if (!data) return;
    setMode(data.wholeLessonFromMinutes === null ? 'minutes' : 'threshold');
    if (data.wholeLessonFromMinutes !== null) setFrom(String(data.wholeLessonFromMinutes));
    setShortCounts(data.shortCounts);
    setReport(data.reportCardShowsSubjects);
  }, [data]);
  const edit = can.presidenza;

  return (
    <Block
      title="Assenze per materia"
      hint="Le ore perse nelle lezioni di ogni materia: nella scheda dello studente, nell’appello, nei voti e nella pagella"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const body = {
              wholeLessonFromMinutes: mode === 'minutes' ? null : Number(from),
              shortCounts,
              reportCardShowsSubjects: report,
            };
            void (async () => {
              if (
                await toast.run(
                  () => call('/school/subject-absence-settings', { method: 'POST', body }),
                  'Scelta salvata',
                )
              )
                void reload();
            })();
          }}
        >
          <SelectField
            label="Un’entrata o un’uscita a metà dell’ora"
            value={mode}
            onChange={setMode}
            disabled={!edit}
            options={[
              ['minutes', 'Conta i minuti persi'] as const,
              ['threshold', 'Da un certo numero di minuti conta l’ora intera'] as const,
            ]}
          />
          {mode === 'threshold' ? (
            <>
              <label className="field">
                L’ora conta intera da questi minuti persi
                <input
                  type="number"
                  name="wholeLessonFromMinutes"
                  min={1}
                  max={120}
                  step={1}
                  required
                  disabled={!edit}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <Checkbox checked={shortCounts} onChange={setShortCounts} disabled={!edit}>
                Sotto questa soglia i minuti persi contano comunque
              </Checkbox>
            </>
          ) : null}
          <Checkbox checked={report} onChange={setReport} disabled={!edit}>
            La pagella mostra le ore di assenza di ogni materia
          </Checkbox>
          <p className="label">
            La validità dell’anno conta sempre i minuti persi: questa scelta vale per le ore di ogni
            materia. La soglia la decide il collegio dei docenti.
          </p>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
