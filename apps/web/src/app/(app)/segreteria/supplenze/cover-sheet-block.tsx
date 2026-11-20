'use client';

import {
  CoverSheetLinkListSchema,
  type CoverSheetSettings,
  CoverSheetSettingsSchema,
  NamedSchema,
  type RotatedCoverSheetLink,
  RotatedCoverSheetLinkSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, SelectField } from '@/components/fields';
import { QrCode } from '@/components/payment-documents';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { clockOf, formatDate, ROLE_LABELS } from '@/lib/format';

type Profile = CoverSheetSettings['profiles'][number];

/** The ATA profiles a school may give the sheet to (the API refuses any other). */
const PROFILES: readonly Profile[] = [
  'school_assistant',
  'dsga',
  'technical_assistant',
  'admin_assistant_students',
  'admin_assistant_staff',
  'secretary',
];

const SCOPES = [
  { value: 'campus', label: 'Solo il proprio plesso', hint: 'Chi ha un plesso vede solo quello.' },
  {
    value: 'school',
    label: 'Tutto l’istituto',
    hint: 'Ognuno vede le ore scoperte di ogni plesso.',
  },
] as const;

const sameSettings = (a: CoverSheetSettings, b: CoverSheetSettings) =>
  a.scope === b.scope &&
  a.supervision === b.supervision &&
  a.publicLinks === b.publicLinks &&
  [...a.profiles].sort().join() === [...b.profiles].sort().join();

/**
 * The day's sheet for the collaboratori scolastici (SUB-9), as the school chooses: which ATA
 * profiles see it and where, «classe vigilata da me», and the links of the plessi for the porter's
 * phone, with a code the presidenza changes when it wants (the old link stops at once).
 */
export function CoverSheetBlock() {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/cover-sheet-settings', { schema: CoverSheetSettingsSchema }),
    [call],
  );
  const campuses = useLoad(() => call('/campuses', { schema: z.array(NamedSchema) }), [call]);
  const links = useLoad(
    () => call('/cover-sheet/links', { schema: CoverSheetLinkListSchema }),
    [call],
  );
  const [choice, setChoice] = useState<CoverSheetSettings | null>(null);
  const [shown, setShown] = useState<(RotatedCoverSheetLink & { campusName: string }) | null>(null);
  const [stopping, setStopping] = useState<{ id: string; campusName: string } | null>(null);
  useEffect(() => setChoice(data ? { ...data, profiles: [...data.profiles] } : null), [data]);
  const changed = Boolean(data && choice && !sameSettings(data, choice));

  async function save() {
    if (!choice) return;
    if (
      await toast.run(
        () => call('/school/cover-sheet-settings', { method: 'POST', body: choice }),
        'Scelte salvate',
      )
    )
      void reload();
  }

  async function rotate(campus: { id: string; name: string }) {
    let made: RotatedCoverSheetLink | null = null;
    const ok = await toast.run(async () => {
      made = await call('/cover-sheet/links', {
        method: 'POST',
        body: { campusId: campus.id },
        schema: RotatedCoverSheetLinkSchema,
      });
    }, 'Nuovo collegamento pronto');
    if (ok && made) {
      setShown({ ...(made as RotatedCoverSheetLink), campusName: campus.name });
      void links.reload();
    }
  }

  const toggleProfile = (role: Profile, on: boolean) =>
    choice &&
    setChoice({
      ...choice,
      profiles: on ? [...choice.profiles, role] : choice.profiles.filter((r) => r !== role),
    });

  return (
    <Block
      title="Foglio per i collaboratori scolastici"
      hint="Le supplenze del giorno in sola lettura: mai i motivi delle assenze"
      action={
        changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva il foglio
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!choice ? (
        <Loading rows={3} />
      ) : (
        <>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Chi lo vede</legend>
            <ul className="plain todo-list">
              {PROFILES.map((role) => (
                <li key={role} className="todo">
                  <Checkbox
                    checked={choice.profiles.includes(role)}
                    onChange={(on) => toggleProfile(role, on)}
                  >
                    {ROLE_LABELS[role] ?? role}
                  </Checkbox>
                </li>
              ))}
            </ul>
          </fieldset>
          <div style={{ maxWidth: 420, marginTop: 12 }}>
            <SelectField
              label="Quali ore vede"
              hint={SCOPES.find((s) => s.value === choice.scope)?.hint}
              value={choice.scope}
              onChange={(scope) => setChoice({ ...choice, scope })}
              options={SCOPES}
            />
          </div>
          <ul className="plain todo-list" style={{ marginTop: 12 }}>
            <li className="todo">
              <Checkbox
                checked={choice.supervision}
                onChange={(on) => setChoice({ ...choice, supervision: on })}
              >
                <span>
                  «Classe vigilata da me»
                  <small className="label" style={{ display: 'block', fontWeight: 400 }}>
                    Il collaboratore segna che vigila una classe scoperta; qui lo vedete accanto
                    all’ora.
                  </small>
                </span>
              </Checkbox>
            </li>
            <li className="todo">
              <Checkbox
                checked={choice.publicLinks}
                onChange={(on) => setChoice({ ...choice, publicLinks: on })}
              >
                <span>
                  Collegamenti senza account per la portineria
                  <small className="label" style={{ display: 'block', fontWeight: 400 }}>
                    Un indirizzo per plesso, con un codice che cambiate quando volete; ogni apertura
                    resta nel registro delle attività.
                  </small>
                </span>
              </Checkbox>
            </li>
          </ul>
          {data?.publicLinks ? (
            <>
              <h3 className="label" style={{ marginTop: 16 }}>
                Collegamenti dei plessi
              </h3>
              {campuses.error ? <ErrorNote error={campuses.error} retry={campuses.reload} /> : null}
              {links.error ? <ErrorNote error={links.error} retry={links.reload} /> : null}
              {!campuses.data ? (
                <Loading rows={2} />
              ) : campuses.data.length === 0 ? (
                <p className="label">
                  La scuola non ha plessi: aggiungili in Classi e cattedre per dare un collegamento
                  a ogni portineria.
                </p>
              ) : (
                <ul className="plain todo-list">
                  {campuses.data.map((campus) => {
                    const link = links.data?.find((l) => l.campusId === campus.id);
                    return (
                      <li key={campus.id} className="todo" style={{ flexWrap: 'wrap' }}>
                        <div className="what">
                          {campus.name}
                          <small>
                            {link
                              ? `Attivo dal ${formatDate(link.createdAt)}, ${
                                  link.lastOpenedAt
                                    ? `ultima apertura il ${formatDate(link.lastOpenedAt)} alle ${clockOf(link.lastOpenedAt)}`
                                    : 'mai aperto'
                                }`
                              : 'Nessun collegamento'}
                          </small>
                        </div>
                        <button
                          type="button"
                          className="btn small line"
                          onClick={() => void rotate(campus)}
                        >
                          {link ? 'Cambia il codice' : 'Crea il collegamento'}
                          <span className="sr-only"> di {campus.name}</span>
                        </button>
                        {link ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setStopping({ id: link.id, campusName: campus.name })}
                          >
                            Spegni<span className="sr-only"> il collegamento di {campus.name}</span>
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : null}
        </>
      )}
      {shown ? (
        <Dialog title={`Collegamento di ${shown.campusName}`} onClose={() => setShown(null)}>
          <p>
            Apritelo sul telefono della portineria o inquadrate il codice QR. Si vede solo adesso:
            il registro tiene solo un’impronta del codice. Il collegamento di prima non funziona
            più.
          </p>
          {shown.qrRows.length ? (
            <QrCode
              rows={shown.qrRows}
              label={`Codice QR del collegamento di ${shown.campusName}`}
            />
          ) : null}
          <p style={{ wordBreak: 'break-all' }}>
            <a href={shown.url}>{shown.url}</a>
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn small accent"
              onClick={() =>
                void toast.run(() => navigator.clipboard.writeText(shown.url), 'Indirizzo copiato')
              }
            >
              Copia l’indirizzo
            </button>
          </div>
        </Dialog>
      ) : null}
      {stopping ? (
        <CancelDialog
          title={`Spegni il collegamento di ${stopping.campusName}`}
          hint="Il telefono della portineria non vedrà più il foglio finché non create un collegamento nuovo."
          confirm="Spegni"
          onClose={() => setStopping(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/cover-sheet/links/${stopping.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Collegamento spento',
              )
            ) {
              setStopping(null);
              void links.reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}
