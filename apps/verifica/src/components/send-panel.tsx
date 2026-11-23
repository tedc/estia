'use client';

import { PaperclipIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { fileNameOf, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { Block, Dialog, Empty, ErrorNote, Loading } from '@registro/ui/blocks';
import { Checkbox, SelectField } from '@registro/ui/fields';
import { useToast } from '@registro/ui/toast';
import { useEffect, useMemo, useState } from 'react';
import {
  type GradeToSend,
  type RegisterAssessment,
  type RegisterGateway,
  type RegisterGrading,
  type RegisterStudent,
  sendOneByOne,
} from '../register-gateway';
import type { ScoredPaper } from '../scoring';
import { type AssessmentWork, assessmentFile } from '../work';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const NONE = '-';

/**
 * «Manda al registro»: the teacher chooses the assessment of the agenda, matches every paper to
 * a student by hand (never automatic), and sends the grades. From outside they are proposals the
 * teacher confirms in the register; from inside the register they are written after a last
 * confirmation here. Names stay in this component's memory: never in the work or its file.
 */
export function SendPanel({
  gateway,
  scored,
  grading,
  work,
  givePaper,
}: {
  gateway: RegisterGateway;
  scored: ScoredPaper[];
  grading: RegisterGrading | null;
  work: AssessmentWork;
  /**
   * Inside the register with the drawer (TOOL-49): the version saved in the drawer becomes the
   * paper of the assessment, in place of the file attached by hand. Saves first what is not saved.
   */
  givePaper?: ((assessment: RegisterAssessment) => Promise<boolean>) | null;
}) {
  const toast = useToast();
  const [assessments, setAssessments] = useState<RegisterAssessment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [students, setStudents] = useState<RegisterStudent[] | null>(null);
  const [match, setMatch] = useState<Record<string, string>>({});
  const [withPoints, setWithPoints] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  // Inside the register every grade written is an act: a paper already written is not offered
  // again (a second click, or a retry after a failure halfway, would write it twice).
  const [written, setWritten] = useState<ReadonlySet<string>>(new Set());

  const load = useMemo(
    () => () => {
      setError(null);
      const now = new Date();
      const from = iso(new Date(now.getTime() - 60 * 86_400_000));
      const to = iso(new Date(now.getTime() + 60 * 86_400_000));
      gateway
        .assessments(from, to)
        .then(setAssessments)
        .catch((e: unknown) =>
          setError(e instanceof Error ? e.message : 'Il registro non risponde.'),
        );
    },
    [gateway],
  );
  useEffect(load, [load]);

  const assessment = assessments?.find((a) => a.id === chosen) ?? null;
  useEffect(() => {
    setStudents(null);
    setMatch({});
    setSent(null);
    setWritten(new Set());
    if (!assessment) return;
    gateway
      .students(assessment)
      .then(setStudents)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Il registro non risponde.'),
      );
  }, [assessment, gateway]);

  const ready = scored.filter((s) => s.complete);
  const rows: { paper: ScoredPaper; studentId: string }[] = ready.flatMap((s) => {
    const studentId = match[s.paper.id];
    return studentId && studentId !== NONE && !written.has(s.paper.id)
      ? [{ paper: s, studentId }]
      : [];
  });
  const writtenTo = new Set([...written].map((id) => match[id]));
  const twice = rows.filter((r, i) => rows.findIndex((x) => x.studentId === r.studentId) !== i);
  const canSendPoints = gateway.mode === 'client' && (grading?.keepPoints ?? false);
  const grades: GradeToSend[] = rows.map((r) => ({
    studentId: r.studentId,
    written: r.paper.written,
    ...(withPoints && canSendPoints
      ? { points: r.paper.points, maxPoints: r.paper.maxPoints }
      : {}),
  }));
  const nameOf = (id: string) => students?.find((s) => s.id === id)?.name ?? '';

  async function send() {
    if (!assessment) return;
    setBusy(true);
    const ok = await toast.run(
      async () => {
        const count =
          gateway.mode === 'session'
            ? await sendOneByOne(
                gateway,
                assessment,
                rows.map((r, i) => ({ key: r.paper.paper.id, grade: grades[i] as GradeToSend })),
                (id) => setWritten((done) => new Set(done).add(id)),
              )
            : await gateway.send(assessment, grades);
        setSent(
          gateway.mode === 'client'
            ? `${count} ${count === 1 ? 'proposta mandata' : 'proposte mandate'}: confermale nel registro, nella verifica o in «Strumenti».`
            : `${count} ${count === 1 ? 'voto registrato' : 'voti registrati'} nel registro.`,
        );
      },
      gateway.mode === 'client' ? 'Proposte mandate al registro' : 'Voti registrati',
    );
    setBusy(false);
    if (ok) setConfirming(false);
  }

  async function give() {
    if (!assessment || !givePaper) return;
    setBusy(true);
    try {
      await givePaper(assessment);
    } finally {
      setBusy(false);
    }
  }

  async function attach() {
    if (!assessment || !gateway.attachPaper) return;
    const text = serializeDocument(wrapDocument(assessmentFile, { ...work, corrections: [] }));
    await toast.run(
      () =>
        gateway.attachPaper?.(assessment, fileNameOf('verifica', work.paper.header.title), text) ??
        Promise.resolve(),
      'Prova allegata alla verifica: studenti e famiglie non la vedono finché non la mostri alla classe.',
    );
  }

  return (
    <Block
      title={gateway.mode === 'client' ? 'Manda al registro' : 'Registra i voti'}
      hint={
        gateway.mode === 'client'
          ? 'Vanno come proposte: diventano voti quando le confermi nel registro.'
          : 'Sei nel registro: i voti si scrivono dopo la tua conferma.'
      }
    >
      {error ? <ErrorNote error={error} retry={load} /> : null}
      {assessments === null && !error ? <Loading text="Carico le tue verifiche…" rows={2} /> : null}
      {assessments && assessments.length === 0 ? (
        <Empty title="Nessuna verifica in agenda nei due mesi intorno a oggi.">
          Programmala nel registro (Agenda), poi torna qui.
        </Empty>
      ) : null}
      {assessments && assessments.length > 0 ? (
        <SelectField
          label="Verifica dell’agenda"
          placeholder="Scegli la verifica"
          value={chosen}
          options={assessments.map((a) => [a.id, a.label] as const)}
          onChange={setChosen}
        />
      ) : null}
      {assessment && givePaper ? (
        <button
          type="button"
          className="btn line"
          aria-disabled={busy || undefined}
          onClick={() => (busy ? undefined : void give())}
        >
          <PaperclipIcon size={16} aria-hidden="true" /> Allega come prova della verifica
        </button>
      ) : null}
      {assessment && gateway.attachPaper && !givePaper ? (
        <button type="button" className="btn line" onClick={() => void attach()}>
          <PaperclipIcon size={16} aria-hidden="true" /> Allega la prova alla verifica
        </button>
      ) : null}
      {assessment && !gateway.attachPaper && !givePaper ? (
        <p className="muted small-text">
          Per allegare la prova alla verifica: «Salva su file», poi allega il file alla verifica
          nell’agenda del registro.
        </p>
      ) : null}
      {assessment && students === null && !error ? (
        <Loading text="Carico la classe…" rows={2} />
      ) : null}
      {assessment && students ? (
        <>
          {ready.length === 0 ? (
            <Empty title="Nessun elaborato finito.">
              Dai i punti a tutte le domande aperte, poi abbina.
            </Empty>
          ) : (
            <fieldset className="ep-rows">
              <legend>Abbina ogni elaborato al suo studente (a mano, guardando il compito)</legend>
              {ready.map((s) =>
                written.has(s.paper.id) ? (
                  <p key={s.paper.id} className="ok-text">
                    Elaborato {s.paper.number}: voto {s.written} registrato per{' '}
                    {nameOf(match[s.paper.id] ?? '')}.
                  </p>
                ) : (
                  <SelectField
                    key={s.paper.id}
                    label={`Elaborato ${s.paper.number}, voto ${s.written}`}
                    value={match[s.paper.id] ?? NONE}
                    options={[
                      [NONE, 'Non mandare'] as const,
                      ...students
                        .filter((st) => !writtenTo.has(st.id))
                        .map((st) => [st.id, st.name] as const),
                    ]}
                    onChange={(id) => setMatch((m) => ({ ...m, [s.paper.id]: id }))}
                  />
                ),
              )}
            </fieldset>
          )}
          {gateway.mode === 'client' ? (
            <Checkbox
              checked={withPoints && canSendPoints}
              disabled={!canSendPoints}
              onChange={setWithPoints}
            >
              {canSendPoints
                ? 'Manda anche i punti (li vedete solo tu e la presidenza)'
                : 'La scuola non tiene i punti: va solo il voto'}
            </Checkbox>
          ) : null}
          {twice.length > 0 ? (
            <p className="error-text" role="alert">
              Lo stesso studente è abbinato a due elaborati: {nameOf(twice[0]?.studentId ?? '')}.
            </p>
          ) : null}
          <button
            type="button"
            className="btn accent"
            disabled={grades.length === 0 || twice.length > 0 || busy}
            onClick={() => (gateway.mode === 'client' ? void send() : setConfirming(true))}
          >
            <PaperPlaneTiltIcon size={16} aria-hidden="true" />{' '}
            {gateway.mode === 'client'
              ? `Manda ${grades.length} ${grades.length === 1 ? 'proposta' : 'proposte'}`
              : `Registra ${grades.length} ${grades.length === 1 ? 'voto' : 'voti'}`}
          </button>
          {sent ? (
            <p className="ok-text" role="status">
              {sent}
            </p>
          ) : null}
        </>
      ) : null}
      {confirming && assessment ? (
        <Dialog title="Registrare questi voti?" onClose={() => setConfirming(false)}>
          <p>{assessment.label}</p>
          <ul>
            {rows.map((r) => (
              <li key={r.studentId}>
                {nameOf(r.studentId)}: <strong>{r.paper.written}</strong> (elaborato{' '}
                {r.paper.paper.number})
              </li>
            ))}
          </ul>
          <div className="tool-actions">
            <button
              type="button"
              className="btn accent"
              disabled={busy}
              onClick={() => void send()}
            >
              Conferma e registra
            </button>
            <button type="button" className="btn line" onClick={() => setConfirming(false)}>
              Annulla
            </button>
          </div>
        </Dialog>
      ) : null}
    </Block>
  );
}
