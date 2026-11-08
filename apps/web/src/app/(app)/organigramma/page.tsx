'use client';

import {
  NamedSchema,
  type Organigram,
  OrganigramSchema,
  STAFF_ASSIGNMENT_KINDS,
  type StaffAssignment,
} from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import {
  BODY_KIND_LABELS,
  BODY_ROLE_LABELS,
  formatDate,
  ROLE_LABELS,
  STAFF_ASSIGNMENT_KIND_LABELS,
} from '@/lib/format';
import { PublicOrganigramBlock } from './public-organigram-block';

type Kind = (typeof STAFF_ASSIGNMENT_KINDS)[number];

/**
 * The organigram of the school year, for the whole staff: the leadership, the assignments
 * (incarichi) by kind, the coordinators of the classes, the departments and committees with
 * their members. The presidenza records and cancels the assignments, and chooses what of them
 * Amministrazione trasparente shows (ORG-2).
 */
export default function OrganigrammaPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const { year, years, error: yearError, loading: yearLoading } = useCurrentYear();
  const [yearId, setYearId] = useState('');
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState<StaffAssignment | null>(null);
  useEffect(() => {
    if (year && !yearId) setYearId(year.id);
  }, [year, yearId]);

  const { data, error, reload } = useLoad(
    async () =>
      yearId ? call(`/organigram?schoolYearId=${yearId}`, { schema: OrganigramSchema }) : null,
    [call, yearId],
  );

  if (yearError) return <ErrorNote error={yearError} />;
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (yearLoading) return <Loading />;
  if (!year)
    return (
      <Empty title="Nessun anno scolastico.">
        L’organigramma è di un anno scolastico: la segreteria lo crea da «Anno e periodi».
      </Empty>
    );
  if (!data) return <Loading />;

  const byKind = STAFF_ASSIGNMENT_KINDS.map(
    (k) => [k, data.assignments.filter((a) => a.kind === k)] as const,
  ).filter(([, list]) => list.length > 0);
  const withoutCoordinator = data.coordinators.filter((c) => !c.coordinator).length;

  return (
    <>
      <PageHead
        title="Organigramma"
        subtitle="Chi fa che cosa nell’anno: incarichi, coordinatori, dipartimenti e commissioni"
        aside={
          <div className="actions">
            {years.length > 1 ? (
              <SelectField
                label="Anno scolastico"
                hideLabel
                className="compact"
                value={yearId}
                onChange={setYearId}
                options={years.map((y) => [y.id, y.label] as const)}
              />
            ) : null}
            {can.presidenza ? (
              <button type="button" className="btn accent" onClick={() => setAdding(true)}>
                Aggiungi un incarico
              </button>
            ) : null}
          </div>
        }
      />
      <div className="stats" style={{ marginBottom: 16 }}>
        <Stat label="Incarichi" value={data.assignments.length} />
        <Stat label="Gruppi di lavoro" value={data.groups.length} />
        <Stat
          label="Classi senza coordinatore"
          value={withoutCoordinator}
          tone={withoutCoordinator > 0 ? 'amber' : undefined}
        />
      </div>

      <Block title="Dirigenza">
        {data.leadership.length === 0 ? (
          <Empty title="Nessun dirigente o DSGA registrato.">
            I ruoli di dirigente, vicepreside e DSGA si assegnano da «Personale e famiglie».
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {data.leadership.map((l) => (
              <li key={`${l.role}-${l.userId}`} className="todo">
                <div className="what">
                  {l.displayName}
                  <small>{ROLE_LABELS[l.role] ?? l.role}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Block>

      <Block title="Incarichi" hint={`${data.assignments.length} in corso`}>
        {byKind.length === 0 ? (
          <Empty title="Nessun incarico per quest’anno.">
            {can.presidenza
              ? 'Aggiungi i collaboratori, le funzioni strumentali, i referenti e i tutor con «Aggiungi un incarico».'
              : 'Gli incarichi li registra la presidenza: qui compaiono appena nominati.'}
          </Empty>
        ) : (
          byKind.map(([kind, list]) => (
            <section
              key={kind}
              style={{ marginTop: 16 }}
              aria-label={STAFF_ASSIGNMENT_KIND_LABELS[kind]}
            >
              <h3 className="label">{STAFF_ASSIGNMENT_KIND_LABELS[kind] ?? kind}</h3>
              <Scroll>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Persona</th>
                      <th scope="col">Incarico</th>
                      <th scope="col">Dal</th>
                      <th scope="col">Al</th>
                      {can.presidenza ? (
                        <th scope="col" className="r">
                          Azioni
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((a) => (
                      <tr key={a.id}>
                        <th scope="row">{a.displayName}</th>
                        <td>
                          {a.title}
                          {a.className ? <span className="muted"> · {a.className}</span> : null}
                          {a.campusName ? <span className="muted"> · {a.campusName}</span> : null}
                        </td>
                        <td className="num">{formatDate(a.startsOn)}</td>
                        <td className="num">{a.endsOn ? formatDate(a.endsOn) : '—'}</td>
                        {can.presidenza ? (
                          <td className="r">
                            <button
                              type="button"
                              className="btn ghost small"
                              onClick={() => setCancelling(a)}
                            >
                              Annulla
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            </section>
          ))
        )}
      </Block>

      <div className="cols">
        <Block title="Coordinatori di classe" hint={`${data.coordinators.length} classi`}>
          {data.coordinators.length === 0 ? (
            <Empty title="Nessuna classe in quest’anno.">
              Le classi si creano da «Classi e cattedre».
            </Empty>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Classe</th>
                    <th scope="col">Coordinatore</th>
                  </tr>
                </thead>
                <tbody>
                  {data.coordinators.map((c) => (
                    <tr key={c.classGroupId}>
                      <th scope="row">{c.className}</th>
                      <td>
                        {c.coordinator ? (
                          c.coordinator.displayName
                        ) : (
                          <span className="tag amber">Da designare</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </Block>
        <Groups groups={data.groups} />
      </div>
      {can.presidenza ? <PublicOrganigramBlock /> : null}

      {adding ? (
        <AddDialog
          schoolYearId={yearId}
          yearBounds={years.find((y) => y.id === yearId) ?? year}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla l’incarico di ${cancelling.displayName}`}
          hint={`${cancelling.title}: resta registrato come annullato, con il motivo.`}
          confirm="Annulla l’incarico"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/staff-assignments/${cancelling.id}/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Incarico annullato',
            );
            if (ok) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

/** Departments and committees (working groups) with their members, the chair first. */
function Groups({ groups }: { groups: Organigram['groups'] }) {
  return (
    <Block
      title="Dipartimenti e commissioni"
      hint={<Link href="/organi">Gestisci negli organi collegiali</Link>}
    >
      {groups.length === 0 ? (
        <Empty title="Nessun gruppo di lavoro.">
          Dipartimenti, commissioni e gruppi di lavoro si creano in «Organi collegiali», con i
          componenti e il referente come presidente.
        </Empty>
      ) : (
        <ul className="plain todo-list">
          {groups.map((g) => (
            <li key={g.bodyId} className="todo">
              <div className="what">
                {g.name} <span className="tag">{BODY_KIND_LABELS[g.kind] ?? g.kind}</span>
                <small>
                  {g.members.length === 0
                    ? 'Nessun componente'
                    : g.members
                        .map((m) =>
                          m.role === 'chair'
                            ? `${m.displayName} (referente)`
                            : m.role === 'member'
                              ? m.displayName
                              : `${m.displayName} (${(BODY_ROLE_LABELS[m.role] ?? m.role).toLowerCase()})`,
                        )
                        .join(', ')}
                </small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

/** A new assignment: who, what, for which class or plesso, from when. */
function AddDialog({
  schoolYearId,
  yearBounds,
  onClose,
  onDone,
}: {
  schoolYearId: string;
  yearBounds: { startsOn: string; endsOn: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, directory } = useSession();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('strategic_function');
  const [busy, setBusy] = useState(false);
  const { data: campuses } = useLoad(
    () => call('/campuses', { schema: z.array(NamedSchema) }),
    [call],
  );
  // One entry per person of the staff (a person has a row per role).
  const staff = [
    ...new Map(
      (directory?.members ?? [])
        .filter((m) => m.role !== 'guardian' && m.role !== 'student')
        .map((m) => [m.userId, m.displayName] as const),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], 'it'));
  const classes = (directory?.classes ?? []).filter((c) => c.schoolYearId === schoolYearId);
  const forClass = kind === 'pcto_tutor' || kind === 'work_placement_tutor';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    setBusy(true);
    const ok = await toast.run(
      () =>
        call('/staff-assignments', {
          method: 'POST',
          body: {
            schoolYearId,
            userId: text('userId'),
            kind,
            title: text('title'),
            ...(forClass && text('classGroupId') ? { classGroupId: text('classGroupId') } : {}),
            ...(text('campusId') ? { campusId: text('campusId') } : {}),
            startsOn: text('startsOn'),
            ...(text('endsOn') ? { endsOn: text('endsOn') } : {}),
          },
        }),
      'Incarico registrato',
    );
    setBusy(false);
    if (ok) onDone();
  }

  return (
    <Dialog title="Aggiungi un incarico" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <SelectField
          label="Tipo di incarico"
          value={kind}
          onChange={setKind}
          options={STAFF_ASSIGNMENT_KINDS.map(
            (k) => [k, STAFF_ASSIGNMENT_KIND_LABELS[k] ?? k] as const,
          )}
        />
        <SelectField
          name="userId"
          label="Persona"
          required
          options={staff.map(([id, name]) => [id, name] as const)}
        />
        <label className="field">
          Incarico
          <input
            name="title"
            required
            minLength={2}
            maxLength={200}
            placeholder="Per esempio «Area 2 – Inclusione» o «Referente bullismo»"
          />
        </label>
        {forClass ? (
          <SelectField
            name="classGroupId"
            label="Classe"
            required={kind === 'pcto_tutor'}
            hint={kind === 'pcto_tutor' ? undefined : 'Facoltativa'}
            options={classes.map((c) => [c.id, c.name] as const)}
          />
        ) : null}
        {campuses && campuses.length > 0 ? (
          <SelectField
            name="campusId"
            label="Plesso"
            required={kind === 'site_head'}
            hint={kind === 'site_head' ? undefined : 'Facoltativo'}
            options={[
              ...(kind === 'site_head' ? [] : [['', 'Tutta la scuola'] as const]),
              ...campuses.map((c) => [c.id, c.name] as const),
            ]}
          />
        ) : null}
        <div className="form-row">
          <DateField
            name="startsOn"
            label="Dal"
            required
            defaultValue={yearBounds.startsOn}
            min={yearBounds.startsOn}
            max={yearBounds.endsOn}
          />
          <DateField
            name="endsOn"
            label="Al"
            hint="Vuoto: per tutto l’anno"
            min={yearBounds.startsOn}
            max={yearBounds.endsOn}
          />
        </div>
        <div className="actions">
          <button type="button" className="btn line" onClick={onClose}>
            Chiudi
          </button>
          <button type="submit" className="btn accent" disabled={busy}>
            Registra l’incarico
          </button>
        </div>
      </form>
    </Dialog>
  );
}
