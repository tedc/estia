'use client';

import { DownloadSimpleIcon, SealCheckIcon } from '@phosphor-icons/react';
import {
  BodySchema,
  type CapMotivation,
  CapMotivationSchema,
  DeliberationSchema,
  type TextbookCosts,
  TextbookCostsSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CAP_VERDICT_LABELS, euro, formatDate } from '@/lib/format';

type Row = TextbookCosts[number];
interface Group {
  key: string;
  level: number;
  courseId: string | null;
  courseName: string | null;
  rows: Row[];
}

/**
 * The prospect of the books' cost by year of course and course of study: spending, cap after the
 * reduction for the format, excess and whether the motivated deliberation of the teachers' board
 * covers it. The CSV goes with the deliberation; the presidenza records the motivation here.
 */
export function CostsBlock({ schoolYearId }: { schoolYearId: string }) {
  const { call, can, download } = useSession();
  const toast = useToast();
  const [motivating, setMotivating] = useState<Group | null>(null);
  const [cancelling, setCancelling] = useState<CapMotivation | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      Promise.all([
        call(`/textbook-adoptions/costs?schoolYearId=${schoolYearId}`, {
          schema: TextbookCostsSchema,
        }),
        call(`/textbook-cap-motivations?schoolYearId=${schoolYearId}`, {
          schema: z.array(CapMotivationSchema),
        }),
      ]),
    [call, schoolYearId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={3} />;
  const [rows, motivations] = data;
  const groups: Group[] = [];
  for (const r of rows) {
    const key = `${r.level}-${r.courseId ?? ''}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = {
        key,
        level: r.level,
        courseId: r.courseId ?? null,
        courseName: r.courseName ?? null,
        rows: [],
      };
      groups.push(g);
    }
    g.rows.push(r);
  }
  const live = motivations.filter((m) => !m.cancellation);
  const toMotivate = rows.filter((r) => r.verdict === 'needs_motivation').length;

  return (
    <Block
      title="Prospetto della spesa per anno di corso e indirizzo"
      hint={
        toMotivate
          ? `${toMotivate} classi oltre il tetto aspettano la delibera motivata`
          : 'Libri proposti e adottati, contro il tetto della scuola'
      }
      action={
        rows.length > 0 ? (
          <button
            type="button"
            className="btn small line"
            onClick={() =>
              void download(
                `/textbook-adoptions/costs.csv?schoolYearId=${schoolYearId}`,
                'prospetto-libri.csv',
              ).catch(toast.error)
            }
          >
            <DownloadSimpleIcon aria-hidden="true" /> Scarica il prospetto da allegare alla delibera
          </button>
        ) : null
      }
    >
      {rows.length === 0 ? (
        <p className="label">
          Nessuna classe in quest’anno: crea le classi per vedere il prospetto.
        </p>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Anno e indirizzo</th>
                <th scope="col">Classe</th>
                <th scope="col" className="r">
                  Spesa
                </th>
                <th scope="col" className="r">
                  Tetto
                </th>
                <th scope="col" className="r">
                  Sforamento
                </th>
                <th scope="col">Esito</th>
                <th scope="col" className="r">
                  Delibera motivata
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.flatMap((g) =>
                g.rows.map((r, i) => {
                  const [label, tone] = CAP_VERDICT_LABELS[r.verdict ?? ''] ?? [
                    r.verdict ?? '',
                    '',
                  ];
                  const motivation = live.find((m) => m.id === r.motivationId) ?? null;
                  return (
                    <tr key={r.classGroupId}>
                      {i === 0 ? (
                        <th scope="rowgroup" rowSpan={g.rows.length}>
                          {g.level}ª{g.courseName ? `, ${g.courseName}` : ''}
                        </th>
                      ) : null}
                      <td>
                        {r.level}ª {r.section}
                        {r.unpricedBooks ? (
                          <div className="label">{r.unpricedBooks} libri senza prezzo</div>
                        ) : null}
                      </td>
                      <td className="r num">{euro(r.totalCents)}</td>
                      <td className="r num">
                        {r.capCents !== null ? euro(r.capCents) : '–'}
                        {r.reductionPercent ? (
                          <div className="label">
                            −{r.reductionPercent}% per formato
                            {r.baseCapCents ? ` su ${euro(r.baseCapCents)}` : ''}
                          </div>
                        ) : null}
                      </td>
                      <td className="r num">{r.excessCents ? euro(r.excessCents) : '–'}</td>
                      <td>
                        <span className={`tag ${tone}`}>{label}</span>
                      </td>
                      <td className="r" style={{ whiteSpace: 'nowrap' }}>
                        {motivation ? (
                          <>
                            <span className="label">{motivation.reference}</span>
                            {can.presidenza ? (
                              <button
                                type="button"
                                className="btn small ghost"
                                aria-label={`Annulla la delibera motivata della ${g.level}ª`}
                                onClick={() => setCancelling(motivation)}
                              >
                                Annulla
                              </button>
                            ) : null}
                          </>
                        ) : r.verdict === 'needs_motivation' && can.presidenza ? (
                          <button
                            type="button"
                            className="btn small line"
                            aria-label={`Registra la delibera motivata della ${g.level}ª${g.courseName ? ` ${g.courseName}` : ''}`}
                            onClick={() => setMotivating(g)}
                          >
                            <SealCheckIcon aria-hidden="true" /> Registra
                          </button>
                        ) : (
                          '–'
                        )}
                      </td>
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </Scroll>
      )}
      {motivating ? (
        <MotivationDialog
          group={motivating}
          schoolYearId={schoolYearId}
          onClose={() => setMotivating(null)}
          onDone={() => {
            setMotivating(null);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla la delibera motivata: ${cancelling.reference}`}
          confirm="Annulla la delibera motivata"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/textbook-cap-motivations/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Delibera motivata annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}

function MotivationDialog({
  group,
  schoolYearId,
  onClose,
  onDone,
}: {
  group: Group;
  schoolYearId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [scope, setScope] = useState(group.courseId ? 'course' : 'level');
  const { data } = useLoad(async () => {
    const bodies = await call('/bodies', { schema: z.array(BodySchema) });
    const boards = bodies.filter((b) => b.kind === 'teachers_board' && !b.cancellation);
    return (
      await Promise.all(
        boards.map((b) =>
          call(`/bodies/${b.id}/deliberations`, { schema: z.array(DeliberationSchema) }).catch(
            () => [],
          ),
        ),
      )
    )
      .flat()
      .filter((d) => d.outcome === 'approved' && !d.cancellation);
  }, [call]);
  return (
    <Dialog title={`Delibera motivata per la ${group.level}ª`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const deliberationId = String(f.get('deliberationId') ?? '');
          const reference = String(f.get('reference') ?? '').trim();
          if (
            await toast.run(
              () =>
                call('/textbook-cap-motivations', {
                  method: 'POST',
                  body: {
                    schoolYearId,
                    level: group.level,
                    ...(scope === 'course' && group.courseId ? { courseId: group.courseId } : {}),
                    motivation: String(f.get('motivation') ?? '').trim(),
                    ...(deliberationId ? { deliberationId } : {}),
                    ...(reference ? { reference } : {}),
                  },
                }),
              'Delibera motivata registrata',
            )
          )
            onDone();
        }}
      >
        {group.courseId ? (
          <SelectField
            label="Vale per"
            value={scope}
            onChange={setScope}
            options={[
              ['course', `La ${group.level}ª di ${group.courseName ?? 'questo indirizzo'}`],
              ['level', `Tutte le ${group.level}ª della scuola`],
            ]}
          />
        ) : null}
        <label className="field">
          Motivazione
          <textarea name="motivation" required minLength={10} maxLength={2000} rows={4} />
        </label>
        <SelectField
          label="Delibera del collegio nel registro"
          name="deliberationId"
          defaultValue=""
          options={[
            ['', '–'],
            ...(data ?? []).map(
              (d) => [d.id, `${d.reference}: ${d.title} (${formatDate(d.meetingDate)})`] as const,
            ),
          ]}
        />
        <label className="field">
          Oppure il riferimento (se la delibera non è nel registro)
          <input name="reference" maxLength={300} placeholder="Delibera n. 12 del 15/05/2027" />
        </label>
        <p className="label">
          La delibera copre lo sforamento solo entro la percentuale della scuola (Parametri › Libri
          di testo). Allega il prospetto scaricato al verbale della seduta.
        </p>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra
        </button>
      </form>
    </Dialog>
  );
}
