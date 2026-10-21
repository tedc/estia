'use client';

import { type Audience, NamedSchema } from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { ROLE_LABELS } from '@/lib/format';
import { useSession } from './session';
import { useLoad } from './use-load';

export type AudienceScope = Audience['scope'];

const SCOPE_LABELS: Record<AudienceScope, string> = {
  school: 'Tutta la scuola',
  class: 'Una classe',
  campus: 'Un plesso',
  people: 'Persone scelte',
};

/** The roles one usually addresses a whole school with, first. */
const MAIN_ROLES = ['teacher', 'guardian', 'student', 'secretary', 'school_assistant'];

/**
 * Who receives a communication or a circular: the fields, inside a form. Read the result with
 * `audienceOf(new FormData(form))`.
 */
export function AudienceFields({
  scopes,
  defaultRoles = ['teacher'],
}: {
  scopes: AudienceScope[];
  defaultRoles?: string[];
}) {
  const { call, can, myClasses, directory } = useSession();
  const [scope, setScope] = useState<AudienceScope>(scopes[0] ?? 'class');
  const { data: campuses } = useLoad(
    () =>
      scopes.includes('campus')
        ? call('/campuses', { schema: z.array(NamedSchema) })
        : Promise.resolve([]),
    [call, scopes.includes('campus')],
  );
  const classes = can.office ? (directory?.classes ?? []) : myClasses;
  const roles = [...MAIN_ROLES, ...Object.keys(ROLE_LABELS).filter((r) => !MAIN_ROLES.includes(r))];
  const include = (
    <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0, flex: '2 1 280px' }}>
      <legend className="label" style={{ marginBottom: 6 }}>
        Destinatari
      </legend>
      <label className="check">
        <input type="checkbox" name="include" value="guardians" defaultChecked /> Famiglie
      </label>
      <label className="check">
        <input type="checkbox" name="include" value="students" /> Studenti
      </label>
      <label className="check">
        <input type="checkbox" name="include" value="teachers" /> Docenti
      </label>
    </fieldset>
  );
  return (
    <>
      <input type="hidden" name="scope" value={scope} />
      {scopes.length > 1 ? (
        <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>
            A chi
          </legend>
          {scopes.map((k) => (
            <label key={k} className="check">
              <input
                type="radio"
                name="scopeChoice"
                value={k}
                checked={scope === k}
                onChange={() => setScope(k)}
              />{' '}
              {SCOPE_LABELS[k]}
            </label>
          ))}
        </fieldset>
      ) : null}
      {scope === 'class' ? (
        <div className="form-row">
          <label className="field">
            Classe
            <select name="classGroupId" required>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {include}
        </div>
      ) : null}
      {scope === 'campus' ? (
        <div className="form-row">
          <label className="field">
            Plesso
            <select name="campusId" required>
              {(campuses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {include}
        </div>
      ) : null}
      {scope === 'school' ? (
        <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>
            Ruoli
          </legend>
          {roles.map((k) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                name="roles"
                value={k}
                defaultChecked={defaultRoles.includes(k)}
              />{' '}
              {ROLE_LABELS[k]}
            </label>
          ))}
        </fieldset>
      ) : null}
      {scope === 'people' ? (
        <label className="field">
          Persone (tieni premuto Ctrl o ⌘ per sceglierne più d’una)
          <select name="userIds" multiple size={8} required>
            {(directory?.members ?? []).map((m) => (
              <option key={m.membershipId} value={m.userId}>
                {m.displayName} ({ROLE_LABELS[m.role]?.toLowerCase()})
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  );
}

/** The audience the fields describe; the API validates it and says what is missing. */
export function audienceOf(f: FormData): Audience {
  const scope = String(f.get('scope')) as AudienceScope;
  const include = f.getAll('include').map(String) as ('teachers' | 'guardians' | 'students')[];
  switch (scope) {
    case 'class':
      return { scope, classGroupId: String(f.get('classGroupId')), include };
    case 'campus':
      return { scope, campusId: String(f.get('campusId')), include };
    case 'people':
      return { scope, userIds: f.getAll('userIds').map(String) };
    default:
      return {
        scope: 'school',
        roles: f.getAll('roles').map(String) as Extract<Audience, { scope: 'school' }>['roles'],
      };
  }
}

/** «Tutta la scuola: docenti, famiglie», «4ª B: famiglie», … */
export function describeAudience(a: Audience, className: (id: string) => string): string {
  const who = {
    teachers: 'docenti',
    guardians: 'famiglie',
    students: 'studenti',
    staff: 'personale',
  } as const;
  switch (a.scope) {
    case 'school':
      return `Tutta la scuola: ${a.roles.map((r) => ROLE_LABELS[r]?.toLowerCase() ?? r).join(', ')}`;
    case 'class':
      return `${className(a.classGroupId)}: ${a.include.map((i) => who[i]).join(', ')}`;
    case 'campus':
      return `Un plesso: ${a.include.map((i) => who[i]).join(', ')}`;
    case 'people':
      return a.userIds.length === 1 ? 'Una persona' : `${a.userIds.length} persone`;
  }
}
