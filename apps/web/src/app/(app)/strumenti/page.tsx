'use client';

import { CheckIcon } from '@phosphor-icons/react';
import { type GradeProposal, GradeProposalListSchema } from '@registro/contracts';
import { useState } from 'react';
import { Checkbox } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ToolsBlock } from '@/components/tools-list';
import { Block, Empty, ErrorNote, GradeChip, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate } from '@/lib/format';

const number = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 2 });

/**
 * The tools of the school (TOOL-3, PRV-2): every tool with what it is for, where it opens, whether
 * the school registered it and the person's own access to revoke; below, the grades a tool
 * proposed, to confirm one by one or all together (only then they are grades). The points are
 * seen here only, by the teacher.
 */
export default function ToolsPage() {
  const { can } = useSession();
  return (
    <>
      <PageHead
        title="Strumenti"
        subtitle="Gli strumenti della scuola, gli accessi che hai dato e le proposte da confermare"
      />
      <ToolsBlock />
      {can.teacher ? <ProposalsBlock /> : null}
    </>
  );
}

function ProposalsBlock() {
  const { call, className, subjectName } = useSession();
  const toast = useToast();
  const [visible, setVisible] = useState(true);
  const [weight, setWeight] = useState('1');
  const [discarding, setDiscarding] = useState<GradeProposal | null>(null);
  const { data, error, reload } = useLoad(
    () => call('/grade-proposals/pending', { schema: GradeProposalListSchema }),
    [call],
  );
  const groups = new Map<string, GradeProposal[]>();
  for (const p of data ?? [])
    groups.set(p.assessmentId, [...(groups.get(p.assessmentId) ?? []), p]);

  async function confirm(path: string, message: string, proposalIds?: string[]) {
    const body = { visibleToFamily: visible, weight: Number(weight), proposalIds };
    const ok = await toast.run(() => call(path, { method: 'POST', body }), message);
    if (ok) void reload();
  }

  return (
    <Block
      title="Voti proposti"
      hint="Diventano voti solo quando li confermi; poi si annullano come gli altri"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : groups.size === 0 ? (
        <Empty title="Nessun voto da confermare.">
          Correggi una verifica nello strumento e usa «Manda al registro»: i voti proposti compaiono
          qui.
        </Empty>
      ) : (
        <>
          <div className="form-row" style={{ marginTop: 12, alignItems: 'end' }}>
            <label className="field" style={{ maxWidth: 140 }}>
              Peso dei voti
              <input
                type="number"
                name="weight"
                min={0}
                max={10}
                step={0.5}
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
            </label>
            <Checkbox checked={visible} onChange={setVisible}>
              I voti confermati sono visibili alla famiglia
            </Checkbox>
          </div>
          {[...groups.entries()].map(([assessmentId, proposals]) => {
            const first = proposals[0];
            if (!first) return null;
            const title = `${className(first.classGroupId)} · ${subjectName(first.subjectId)} · ${formatDate(first.date)}`;
            return (
              <section key={assessmentId} style={{ marginTop: 20 }} aria-label={title}>
                <div className="head">
                  <h3>{title}</h3>
                  <button
                    type="button"
                    className="btn small accent"
                    onClick={() =>
                      void confirm(
                        `/assessments/${assessmentId}/grade-proposals/confirm`,
                        'Voti confermati',
                        // Only the proposals on screen: one the tool sends meanwhile waits here.
                        proposals.map((p) => p.id),
                      )
                    }
                  >
                    <CheckIcon size={14} aria-hidden="true" /> Conferma tutti ({proposals.length})
                  </button>
                </div>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Studente</th>
                      <th scope="col">Voto proposto</th>
                      <th scope="col">Punti</th>
                      <th scope="col">Commento</th>
                      <th scope="col">
                        <span className="sr-only">Azioni</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {proposals.map((p) => (
                      <tr key={p.id}>
                        <th scope="row">{p.studentName}</th>
                        <td>
                          <GradeChip written={p.written} value={p.value} />
                        </td>
                        <td className="num">
                          {p.points !== null && p.maxPoints !== null
                            ? `${number(p.points)} / ${number(p.maxPoints)}`
                            : '—'}
                        </td>
                        <td>{p.comment ?? '—'}</td>
                        <td>
                          <div className="actions">
                            <button
                              type="button"
                              className="btn small line"
                              aria-label={`Conferma il voto di ${p.studentName}`}
                              onClick={() =>
                                void confirm(`/grade-proposals/${p.id}/confirm`, 'Voto confermato')
                              }
                            >
                              Conferma
                            </button>
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Scarta la proposta per ${p.studentName}`}
                              onClick={() => setDiscarding(p)}
                            >
                              Scarta
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="label">Da {first.clientName}</p>
              </section>
            );
          })}
        </>
      )}
      {discarding ? (
        <CancelDialog
          title={`Scarta la proposta per ${discarding.studentName}`}
          hint="La proposta resta nel registro come scartata: non diventa un voto."
          confirm="Scarta la proposta"
          onClose={() => setDiscarding(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/grade-proposals/${discarding.id}/discard`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Proposta scartata',
            );
            if (ok) {
              setDiscarding(null);
              void reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}
