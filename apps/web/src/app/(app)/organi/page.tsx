'use client';

import {
  BODY_KINDS,
  type Body,
  BodyMeetingSchema,
  BodySchema,
  CreatedResponseSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField, TimeField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { BODY_KIND_LABELS, formatInstant, romeOffset, todayIso } from '@/lib/format';

/**
 * Organi collegiali of the year: class councils, the teachers' board, the school council, … with
 * their meetings. A meeting opens the session page: attendance, minutes point by point,
 * deliberations.
 */
export default function BodiesPage() {
  const { call, can, className } = useSession();
  const router = useRouter();
  const toast = useToast();
  const { year, error: yearError } = useCurrentYear();
  const [creating, setCreating] = useState(false);
  const [convening, setConvening] = useState<Body | null>(null);
  const { data, error, reload } = useLoad(async () => {
    if (!year) return [];
    const bodies = await call(`/bodies?schoolYearId=${year.id}`, { schema: z.array(BodySchema) });
    const live = bodies.filter((b) => !b.cancellation);
    const meetings = await Promise.all(
      live.map((b) =>
        call(`/bodies/${b.id}/meetings`, { schema: z.array(BodyMeetingSchema) }).catch(() => []),
      ),
    );
    return live.map((body, i) => ({ body, meetings: meetings[i] ?? [] }));
  }, [call, year?.id]);

  if (error || yearError) return <ErrorNote error={error ?? yearError ?? ''} retry={reload} />;
  if (!data) return <Loading />;
  const now = new Date().toISOString();
  const upcoming = data
    .flatMap((d) => d.meetings.filter((m) => !m.cancellation).map((m) => ({ ...m, body: d.body })))
    .filter((m) => m.scheduledAt >= `${todayIso()}T00:00`)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  return (
    <>
      <PageHead
        title="Organi collegiali"
        subtitle={
          year ? `Anno ${year.label}: convocazioni, presenze, verbali e delibere` : undefined
        }
        aside={
          can.office ? (
            <button type="button" className="btn" onClick={() => setCreating(true)}>
              Nuovo organo
            </button>
          ) : null
        }
      />
      <Block title="Prossime sedute" hint={`${upcoming.length}`}>
        {upcoming.length === 0 ? (
          <Empty title="Nessuna seduta in programma.">
            Chi presiede un organo lo convoca con «Convoca»; le sedute in cui sei componente
            compaiono qui.
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {upcoming.map((m) => (
              <li key={m.id} className="todo">
                <div className="what">
                  <Link href={`/organi/sedute/${m.id}`}>{m.body.name}</Link>
                  <small>
                    {formatInstant(m.scheduledAt)}, {m.place}. {m.agenda.length} punti all’ordine
                    del giorno
                  </small>
                </div>
                {m.scheduledAt <= now ? <span className="tag accent">In corso</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Block>
      <Block title="Organi" hint={`${data.length}`}>
        {data.length === 0 ? (
          <Empty title="Nessun organo per quest’anno.">
            {can.office
              ? 'Crea i consigli di classe, il collegio e il consiglio d’istituto con «Nuovo organo».'
              : 'La segreteria crea gli organi dell’anno.'}
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {data.map(({ body, meetings }) => {
              const past = meetings
                .filter((m) => !m.cancellation && m.scheduledAt < `${todayIso()}T00:00`)
                .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
              return (
                <li key={body.id} className="todo">
                  <div className="what">
                    {body.name}
                    <small>
                      {BODY_KIND_LABELS[body.kind]}
                      {body.classGroupId ? `, ${className(body.classGroupId)}` : ''}
                      {past[0] ? (
                        <>
                          . Ultima seduta:{' '}
                          <Link href={`/organi/sedute/${past[0].id}`}>
                            {formatInstant(past[0].scheduledAt)}
                          </Link>
                        </>
                      ) : null}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn small line"
                    aria-label={`Convoca: ${body.name}`}
                    onClick={() => setConvening(body)}
                  >
                    Convoca
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Block>

      {creating && year ? (
        <Dialog title="Nuovo organo" onClose={() => setCreating(false)}>
          <NewBodyForm
            schoolYearId={year.id}
            onDone={() => {
              setCreating(false);
              void reload();
            }}
          />
        </Dialog>
      ) : null}
      {convening ? (
        <Dialog title={`Convoca: ${convening.name}`} wide onClose={() => setConvening(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const date = String(f.get('date'));
              const urgent = String(f.get('urgentReason') ?? '').trim();
              const onlineUrl = String(f.get('onlineUrl') ?? '').trim();
              let id = '';
              const ok = await toast.run(async () => {
                id = (
                  await call(`/bodies/${convening.id}/meetings`, {
                    method: 'POST',
                    schema: CreatedResponseSchema,
                    body: {
                      scheduledAt: `${date}T${String(f.get('time'))}:00${romeOffset(date)}`,
                      place: String(f.get('place')).trim(),
                      ...(onlineUrl ? { onlineUrl } : {}),
                      agenda: String(f.get('agenda'))
                        .split('\n')
                        .map((l) => l.trim())
                        .filter(Boolean),
                      ...(urgent ? { urgentReason: urgent } : {}),
                    },
                  })
                ).id;
              }, 'Seduta convocata: i componenti ricevono la convocazione');
              if (ok) router.push(`/organi/sedute/${id}`);
            }}
          >
            <div className="form-row">
              <DateField label="Giorno" name="date" required min={todayIso()} />
              <TimeField label="Ora" name="time" required defaultValue="15:00" />
              <label className="field">
                Luogo
                <input
                  name="place"
                  required
                  minLength={2}
                  maxLength={300}
                  placeholder="Aula magna"
                />
              </label>
            </div>
            <label className="field">
              Link alla riunione online (facoltativo, HTTPS)
              <input name="onlineUrl" type="url" maxLength={2048} placeholder="https://…" />
            </label>
            <label className="field">
              Ordine del giorno (un punto per riga)
              <textarea
                name="agenda"
                required
                style={{ minHeight: 140 }}
                defaultValue={'Lettura e approvazione del verbale precedente\nVarie ed eventuali'}
              />
            </label>
            <label className="field">
              Motivo dell’urgenza (solo se convochi con meno preavviso di quello della scuola)
              <input name="urgentReason" maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Convoca
            </button>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}

function NewBodyForm({ schoolYearId, onDone }: { schoolYearId: string; onDone: () => void }) {
  const { call, directory } = useSession();
  const toast = useToast();
  const [kind, setKind] = useState<(typeof BODY_KINDS)[number]>('class_council');
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const classGroupId = String(f.get('classGroupId') ?? '');
        if (
          await toast.run(
            () =>
              call('/bodies', {
                method: 'POST',
                body: {
                  schoolYearId,
                  kind,
                  name: String(f.get('name')).trim(),
                  ...(kind === 'class_council' && classGroupId ? { classGroupId } : {}),
                },
              }),
            'Organo creato',
          )
        )
          onDone();
      }}
    >
      <SelectField
        label="Tipo"
        value={kind}
        onChange={(v) => setKind(v as typeof kind)}
        options={BODY_KINDS.filter((k) => k !== 'glo').map(
          (k) => [k, BODY_KIND_LABELS[k] ?? k] as const,
        )}
      />
      {kind === 'class_council' ? (
        <SelectField
          label="Classe (i docenti e i rappresentanti eletti ne fanno parte di diritto)"
          name="classGroupId"
          required
          options={(directory?.classes ?? []).map((c) => [c.id, c.name] as const)}
        />
      ) : null}
      <label className="field">
        Nome
        <input
          name="name"
          required
          minLength={3}
          maxLength={200}
          placeholder="Consiglio della 4ª B"
        />
      </label>
      <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
        Crea
      </button>
    </form>
  );
}
