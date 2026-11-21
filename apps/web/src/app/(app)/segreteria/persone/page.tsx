'use client';

import { AddMemberResponseSchema, InviteMembersResponseSchema } from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { SelectField, useFieldErrors } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, PageHead, Scroll, Segmented } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/format';

const STAFF = ['principal', 'vice_principal', 'secretary', 'teacher', 'class_coordinator'];

/** Staff and families of the school, with their roles; adding someone gives them a role. */
export default function PeoplePage() {
  const { call, can, directory, reload, subjectName, className } = useSession();
  const toast = useToast();
  const [filter, setFilter] = useState<'staff' | 'families'>('staff');
  const [adding, setAdding] = useState(false);
  const [role, setRole] = useState('teacher');
  const [query, setQuery] = useState('');
  const fields = useFieldErrors();
  const members = directory?.members ?? [];
  const byUser = new Map<string, { name: string; email: string; roles: string[] }>();
  for (const m of members) {
    const entry = byUser.get(m.userId) ?? { name: m.displayName, email: m.email, roles: [] };
    entry.roles.push(m.role);
    byUser.set(m.userId, entry);
  }
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = [...byUser.entries()]
    .filter(([, p]) =>
      filter === 'staff'
        ? p.roles.some((r) => STAFF.includes(r))
        : p.roles.some((r) => !STAFF.includes(r)),
    )
    .filter(([, p]) => words.every((w) => `${p.name} ${p.email}`.toLowerCase().includes(w)))
    .sort((a, b) => a[1].name.localeCompare(b[1].name, 'it'));

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    fields.clear();
    const taxCode = String(f.get('taxCode') ?? '').trim();
    // Nobody chooses another person's password (SEC-2): the personnel get an invitation.
    try {
      const added = await call('/members', {
        method: 'POST',
        body: {
          email: String(f.get('email')).trim(),
          displayName: String(f.get('displayName')).trim(),
          role,
          ...(taxCode ? { taxCode } : {}),
        },
        schema: AddMemberResponseSchema,
      });
      toast.ok(
        added.invited
          ? 'Persona aggiunta: riceve per email l’invito ad accedere'
          : 'Persona aggiunta',
      );
      setAdding(false);
      reload();
    } catch (error) {
      toast.error(error);
      // The field the API refuses is marked, with its message under it (WCAG 3.3.1).
      fields.fail(error, form, {
        byCode: { invalid_tax_code: 'taxCode', tax_code_mismatch: 'taxCode' },
      });
    }
  }

  /** Every member of the personnel without a password of their own gets a new invitation. */
  async function inviteAgain() {
    try {
      const result = await call('/members/invitations', {
        method: 'POST',
        body: {},
        schema: InviteMembersResponseSchema,
      });
      toast.ok(
        result.invited.length
          ? `Inviti mandati: ${result.invited.length}`
          : 'Tutto il personale ha già una password sua',
      );
    } catch (error) {
      toast.error(error);
    }
  }

  return (
    <>
      <PageHead
        title="Personale e famiglie"
        subtitle={`${byUser.size} persone con un ruolo nella scuola`}
        aside={
          <div className="actions">
            <Segmented
              label="Mostra"
              value={filter}
              onChange={setFilter}
              options={[
                ['staff', 'Personale'],
                ['families', 'Famiglie e studenti'],
              ]}
            />
            <label className="sr-only" htmlFor="q">
              Cerca
            </label>
            <input
              id="q"
              className="input"
              placeholder="Cerca"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ width: 180 }}
            />
            <button type="button" className="btn line" onClick={inviteAgain}>
              Invita chi non ha la password
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                fields.clear();
                setAdding(true);
              }}
            >
              Aggiungi una persona
            </button>
          </div>
        }
      />
      <Block title={filter === 'staff' ? 'Personale' : 'Famiglie e studenti'}>
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Email</th>
                <th scope="col">Ruoli</th>
                {filter === 'staff' ? <th scope="col">Cattedre</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map(([userId, p]) => {
                const posts = (directory?.teachings ?? []).filter((t) => t.teacherId === userId);
                return (
                  <tr key={userId}>
                    <th scope="row">
                      {filter === 'staff' && can.has('staff.admin') ? (
                        <Link href={`/segreteria/personale/${userId}`}>{p.name}</Link>
                      ) : (
                        p.name
                      )}
                    </th>
                    <td className="label">{p.email}</td>
                    <td>
                      <div className="tags">
                        {p.roles.map((r) => (
                          <span key={r} className="tag">
                            {ROLE_LABELS[r]}
                          </span>
                        ))}
                      </div>
                    </td>
                    {filter === 'staff' ? (
                      <td className="label">
                        {posts.length ? (
                          posts
                            .map((t) => `${subjectName(t.subjectId)} ${className(t.classGroupId)}`)
                            .join(', ')
                        ) : p.roles.includes('teacher') ? (
                          <span className="amber-text">Nessuna</span>
                        ) : (
                          ''
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Scroll>
        <p className="label" style={{ marginTop: 10 }}>
          Un ruolo in più (per esempio coordinatore) si dà aggiungendo di nuovo la persona, con la
          stessa email.
        </p>
      </Block>
      {adding ? (
        <Dialog title="Aggiungi una persona" onClose={() => setAdding(false)}>
          <form className="form" onSubmit={add}>
            <SelectField
              label="Ruolo"
              value={role}
              onChange={setRole}
              options={Object.entries(ROLE_LABELS)}
            />
            <label className="field">
              Nome e cognome
              <input
                name="displayName"
                required
                maxLength={200}
                autoComplete="off"
                {...fields.control('displayName')}
              />
              {fields.message('displayName')}
            </label>
            <label className="field">
              Email
              <input
                name="email"
                type="email"
                required
                autoComplete="off"
                {...fields.control('email')}
              />
              {fields.message('email')}
            </label>
            <label className="field">
              Codice fiscale
              <input name="taxCode" maxLength={16} {...fields.control('taxCode')} />
              {fields.message('taxCode')}
            </label>
            {STAFF.includes(role) ? (
              <p className="label">
                La password la sceglie la persona: riceve per email un invito, valido tre giorni.
                Con il codice fiscale può entrare anche con SPID o CIE.
              </p>
            ) : (
              <p className="label">
                Genitori e studenti entrano con SPID o CIE, senza password: serve il codice fiscale,
                perché l’accesso si riconosce da quello e non dall’email.
              </p>
            )}
            <div className="actions">
              <button type="submit" className="btn accent">
                Aggiungi
              </button>
              <button type="button" className="btn ghost" onClick={() => setAdding(false)}>
                Annulla
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
