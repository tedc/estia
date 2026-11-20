'use client';

import { CloudArrowDownIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import {
  type ClientTimetablePlanning,
  ClientTimetablePlanningSchema,
  SentTimetableDraftSchema,
} from '@registro/contracts';
import {
  draftHoursOf,
  type TimetableWorkbook,
  workbookFromRegister,
} from '@registro/domain/src/timetable-workbook';
import { registerClient } from '@registro/tool-kit';
import { type useRegister, useTool } from '@registro/tool-kit/react';
import { Block, Dialog, Empty } from '@registro/ui/blocks';
import { SelectField } from '@registro/ui/fields';
import { useToast } from '@registro/ui/toast';
import { useState } from 'react';
import { type PeopleNames, registerNamesOf } from '../lib/register-names';
import type { TimetableState, UpdateWork } from '../lib/timetable-state';

type Register = ReturnType<typeof useRegister>;

/**
 * With the register (PRV-2): its data of a year in, with the register's ids, and the timetable
 * back as a draft. The draft is a proposal: it becomes the timetable in force only when the
 * presidenza publishes it in the register (Orario › Generatore). Names come at the moment and
 * stay in the work only as the person saves it.
 */
export function RegisterWork({
  wb,
  update,
  state,
  register,
  onPeople,
}: {
  wb: TimetableWorkbook;
  update: UpdateWork;
  state: TimetableState;
  register: Register;
  /** The names of the register's teachers, for this page only (never in the work's files). */
  onPeople: (names: PeopleNames) => void;
}) {
  const toast = useToast();
  const tool = useTool();
  const [planning, setPlanning] = useState<ClientTimetablePlanning | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ id: string; ok: boolean; violations: string[] } | null>(null);
  const r = register.state;

  if (r.status === 'unavailable')
    return (
      <Empty title="Questa copia di «Orario» lavora da sola.">
        Chi la pubblica può collegarla al registro della scuola (vedi «Aiuto»). Intanto importa i
        fogli delle cattedre e dei docenti ed esporta l’orario come file.
      </Empty>
    );
  if (r.status !== 'connected')
    return (
      <Empty title="Collega il registro per leggerne i dati e mandargli l’orario.">
        Usa «Collega il registro» qui a lato: entra chi in segreteria prepara l’orario.
      </Empty>
    );
  const connected = r;
  const client = () =>
    registerClient(
      tool.config.register as NonNullable<typeof tool.config.register>,
      connected.connection,
    );

  async function read(yearId: string | null) {
    setBusy(true);
    try {
      const answer = await client().get('/client/timetable/planning', {
        query: yearId ? { schoolYearId: yearId } : {},
      });
      if (!answer.ok) throw new Error(answer.error.message);
      const data = ClientTimetablePlanningSchema.parse(answer.data);
      setPlanning(data);
      setYear(data.schoolYearId);
      // Reading the same year again puts the names back in a work kept without them.
      if (wb.register?.schoolYearId === data.schoolYearId)
        onPeople(registerNamesOf(workbookFromRegister(data, '').workbook));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  function take() {
    if (!planning) return;
    const { workbook, withoutHours } = workbookFromRegister(
      planning,
      `Orario ${planning.schoolYearLabel}`,
    );
    onPeople(registerNamesOf(workbook));
    update(() => workbook);
    setConfirm(false);
    toast.ok(
      withoutHours > 0
        ? `Dati del registro presi; ${withoutHours} cattedre senza ore restano fuori.`
        : 'Dati del registro presi.',
    );
  }

  async function send() {
    if (!wb.timetable || !wb.register) return;
    setBusy(true);
    try {
      const answer = await client().post('/client/timetable/drafts', {
        body: {
          schoolYearId: wb.register.schoolYearId,
          seed: wb.timetable.seed,
          iterations: Math.max(1000, wb.timetable.iterations),
          hours: draftHoursOf(state.prepared, state.placements).map(({ roomId: _, ...h }) => h),
        },
      });
      if (!answer.ok) throw new Error(answer.error.message);
      const out = SentTimetableDraftSchema.parse(answer.data);
      setSent(out);
      toast.ok('Bozza mandata al registro: la presidenza la vede fra le bozze.');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  const canSend = Boolean(wb.register && wb.timetable && !state.stale);
  return (
    <div className="stack">
      <Block
        title="Dati dal registro"
        hint="Classi, cattedre con le ore, docenti, aule e desiderata"
      >
        <div className="tool-actions">
          <button
            type="button"
            className="btn line"
            disabled={busy}
            onClick={() => void read(year)}
          >
            <CloudArrowDownIcon size={16} aria-hidden="true" /> Leggi i dati del registro
          </button>
        </div>
        {planning ? (
          <div className="stack-tight" style={{ marginTop: 12 }}>
            {planning.years.length > 1 ? (
              <SelectField
                label="Anno scolastico"
                options={planning.years.map((y) => [y.id, y.label] as const)}
                value={year ?? planning.schoolYearId}
                onChange={(id) => void read(id)}
              />
            ) : null}
            <p>
              <strong>{planning.schoolYearLabel}</strong>: {planning.posts.length} cattedre,{' '}
              {planning.teachers.length} docenti, {planning.rooms.length} aule.
            </p>
            {planning.problems.length > 0 ? (
              <div className="callout amber" role="status">
                <div>
                  Nel registro mancano ancora dei dati:
                  <ul className="problems">
                    {planning.problems.slice(0, 10).map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
            <div className="tool-actions">
              <button type="button" className="btn accent" onClick={() => setConfirm(true)}>
                Usa questi dati
              </button>
            </div>
          </div>
        ) : null}
      </Block>
      <Block
        title="Manda l’orario al registro"
        hint="Come bozza: diventa vigente solo se la presidenza la pubblica"
      >
        {!wb.register ? (
          <p className="muted">
            Si manda un orario fatto sui dati del registro: prima «Leggi i dati del registro» e «Usa
            questi dati», poi genera.
          </p>
        ) : !wb.timetable ? (
          <p className="muted">Genera l’orario, ritoccalo se serve, poi mandalo da qui.</p>
        ) : null}
        <div className="tool-actions">
          <button
            type="button"
            className="btn accent"
            disabled={!canSend || busy}
            onClick={() => void send()}
          >
            <PaperPlaneTiltIcon size={16} aria-hidden="true" /> Manda come bozza
          </button>
        </div>
        {sent ? (
          <div
            className={`callout ${sent.ok ? 'green' : 'amber'}`}
            role="status"
            style={{ marginTop: 12 }}
          >
            <div>
              {sent.ok
                ? 'Il registro ha controllato la bozza: nessuna regola rigida violata.'
                : 'Il registro ha ricevuto la bozza, ma con regole rigide violate:'}
              {sent.violations.length > 0 ? (
                <ul className="problems">
                  {sent.violations.slice(0, 10).map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}
      </Block>
      {confirm ? (
        <Dialog title="Usare i dati del registro?" onClose={() => setConfirm(false)}>
          <p>
            Il lavoro aperto viene sostituito dai dati del registro. Se non l’hai salvato su file,
            salvalo prima dal pannello a lato.
          </p>
          <div className="form-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn accent" onClick={take}>
              Sostituisci con i dati del registro
            </button>
            <button type="button" className="btn line" onClick={() => setConfirm(false)}>
              Annulla
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
