'use client';

import {
  CertificateSchema,
  type CompetenceModelResponse,
  CompetenceModelSchema,
  EnrollmentSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { byName, formatDate, fullName, todayIso } from '@/lib/format';

/**
 * Certificazione delle competenze at the end of the biennio: the class council gives a level per
 * axis of the school's model (a level below the base one is motivated), the presidenza issues it.
 */
export default function CompetencesPage() {
  const { call, can, myClasses } = useSession();
  const toast = useToast();
  const [modelId, setModelId] = useState('');
  const [classId, setClassId] = useState('');
  const [student, setStudent] = useState<{ id: string; name: string } | null>(null);
  const models = useLoad(
    () => call('/competence-models', { schema: z.array(CompetenceModelSchema) }),
    [call],
  );
  const live = (models.data ?? []).filter((m) => !m.cancellation);
  const model = live.find((m) => m.id === modelId) ?? live[0] ?? null;
  const classes = myClasses.filter(
    (c) => !model || model.definition.levelsOfCourse.includes(c.level),
  );
  useEffect(() => {
    if (!classes.some((c) => c.id === classId)) setClassId(classes[0]?.id ?? '');
  }, [classes, classId]);
  const today = todayIso();
  const roster = useLoad(async () => {
    if (!classId) return [];
    const enrollments = await call(`/classes/${classId}/enrollments?date=${today}`, {
      schema: z.array(EnrollmentSchema),
    });
    const certificates = await Promise.all(
      enrollments.map((e) =>
        call(`/students/${e.studentId}/competence-certificates`, {
          schema: z.array(CertificateSchema),
        }).catch(() => []),
      ),
    );
    return enrollments
      .map((e, i) => ({
        enrollment: e,
        certificates: (certificates[i] ?? []).filter((c) => !c.cancellation),
      }))
      .sort((a, b) => byName(a.enrollment.student, b.enrollment.student));
  }, [call, classId, today]);
  const [cancelling, setCancelling] = useState<string | null>(null);

  async function act(path: string, done: string, body: unknown = {}) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) void roster.reload();
  }

  if (models.error) return <ErrorNote error={models.error} retry={models.reload} />;
  if (!models.data) return <Loading />;
  return (
    <>
      <PageHead
        title="Certificazione delle competenze"
        subtitle="Fine del biennio: un livello per asse, deciso dal consiglio di classe"
        aside={
          <div className="actions">
            {live.length > 1 ? (
              <label className="label actions">
                Modello
                <select
                  className="input small"
                  style={{ width: 'auto' }}
                  value={model?.id ?? ''}
                  onChange={(e) => setModelId(e.target.value)}
                >
                  {live.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {classes.length > 0 ? (
              <label className="label actions">
                Classe
                <select
                  className="input small"
                  style={{ width: 'auto' }}
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        }
      />
      {!model ? (
        <Empty title="Nessun modello di certificato.">
          {can.office ? (
            <button
              type="button"
              className="btn small"
              style={{ marginTop: 8 }}
              onClick={async () => {
                if (
                  await toast.run(
                    () =>
                      call('/competence-models', {
                        method: 'POST',
                        body: {
                          name: 'Certificato delle competenze di base',
                          reference: 'DM 9/2010',
                        },
                      }),
                    'Modello creato',
                  )
                )
                  void models.reload();
              }}
            >
              Crea il modello ministeriale
            </button>
          ) : (
            'La segreteria crea il modello della scuola.'
          )}
        </Empty>
      ) : classes.length === 0 ? (
        <Empty title="Nessuna classe da certificare.">
          Il modello «{model.name}» vale per le classi{' '}
          {model.definition.levelsOfCourse.map((l) => `${l}ª`).join(', ')}.
        </Empty>
      ) : roster.error ? (
        <ErrorNote error={roster.error} retry={roster.reload} />
      ) : !roster.data ? (
        <Loading />
      ) : (
        <Block title={model.name} hint={model.reference}>
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Studente</th>
                  {model.definition.axes.map((a) => (
                    <th key={a.key} scope="col">
                      {a.title}
                    </th>
                  ))}
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {roster.data.map(({ enrollment: e, certificates }) => {
                  const cert = certificates.find((c) => c.model.id === model.id) ?? null;
                  return (
                    <tr key={e.id}>
                      <th scope="row">
                        {fullName(e.student)}
                        {cert ? (
                          <div className="label">
                            Deciso il {formatDate(cert.decidedOn)}
                            {cert.issuedAt ? ', rilasciato' : ', da rilasciare'}
                          </div>
                        ) : null}
                      </th>
                      {model.definition.axes.map((a) => {
                        const ax = cert?.axes.find((x) => x.key === a.key);
                        return (
                          <td
                            key={a.key}
                            className={
                              ax?.level === model.definition.notReachedLevel
                                ? 'red-text'
                                : undefined
                            }
                          >
                            {ax?.levelLabel ?? '–'}
                          </td>
                        );
                      })}
                      <td className="r" style={{ whiteSpace: 'nowrap' }}>
                        {!cert ? (
                          <button
                            type="button"
                            className="btn small line"
                            aria-label={`Certifica ${fullName(e.student)}`}
                            onClick={() =>
                              setStudent({ id: e.studentId, name: fullName(e.student) })
                            }
                          >
                            Certifica
                          </button>
                        ) : (
                          <>
                            {!cert.issuedAt && can.presidenza ? (
                              <button
                                type="button"
                                className="btn small"
                                aria-label={`Rilascia il certificato di ${fullName(e.student)}`}
                                onClick={() =>
                                  void act(
                                    `/competence-certificates/${cert.id}/issue`,
                                    'Certificato rilasciato',
                                  )
                                }
                              >
                                Rilascia
                              </button>
                            ) : null}{' '}
                            {can.office ? (
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Annulla il certificato di ${fullName(e.student)}`}
                                onClick={() => setCancelling(cert.id)}
                              >
                                Annulla
                              </button>
                            ) : null}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        </Block>
      )}
      {student && model ? (
        <CertificateDialog
          model={model}
          student={student}
          onClose={() => setStudent(null)}
          onDone={() => {
            setStudent(null);
            void roster.reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla il certificato"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            setCancelling(null);
            await act(`/competence-certificates/${cancelling}/cancel`, 'Certificato annullato', {
              reason,
            });
          }}
        />
      ) : null}
    </>
  );
}

function CertificateDialog({
  model,
  student,
  onClose,
  onDone,
}: {
  model: CompetenceModelResponse;
  student: { id: string; name: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const d = model.definition;
  const [levels, setLevels] = useState<Record<string, string>>({});
  return (
    <Dialog title={`Certificato di ${student.name}`} wide onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const motivations = Object.fromEntries(
            d.axes
              .map((a) => [a.key, String(f.get(`m-${a.key}`) ?? '').trim()] as const)
              .filter(([, m]) => m),
          );
          if (
            await toast.run(
              () =>
                call('/competence-certificates', {
                  method: 'POST',
                  body: {
                    studentId: student.id,
                    modelId: model.id,
                    levels: Object.fromEntries(
                      d.axes.map((a) => [a.key, String(f.get(`l-${a.key}`))]),
                    ),
                    motivations,
                    decidedOn: String(f.get('decidedOn')),
                  },
                }),
              'Certificato registrato',
            )
          )
            onDone();
        }}
      >
        {d.axes.map((a) => (
          <fieldset
            key={a.key}
            className="stack tight"
            style={{ border: 0, padding: 0, margin: 0 }}
          >
            <legend style={{ fontWeight: 600 }}>{a.title}</legend>
            <p className="label">{a.competences.join('; ')}</p>
            <label className="field">
              Livello
              <select
                name={`l-${a.key}`}
                required
                defaultValue=""
                onChange={(e) => setLevels({ ...levels, [a.key]: e.target.value })}
              >
                <option value="" disabled>
                  Scegli
                </option>
                {d.levels.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            {levels[a.key] === d.notReachedLevel ? (
              <label className="field">
                Motivazione (il livello base non è raggiunto)
                <input name={`m-${a.key}`} required minLength={3} maxLength={2000} />
              </label>
            ) : null}
          </fieldset>
        ))}
        <label className="field" style={{ maxWidth: 240 }}>
          Deciso dal consiglio il
          <input type="date" name="decidedOn" required defaultValue={todayIso()} max={todayIso()} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra
        </button>
      </form>
    </Dialog>
  );
}
