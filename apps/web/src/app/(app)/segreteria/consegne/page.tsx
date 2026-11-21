'use client';

import {
  CreatedResponseSchema,
  DeliveryCampaignSchema,
  DocumentTemplateSummarySchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  DELIVERY_AUDIENCE_LABELS,
  DELIVERY_CAMPAIGN_STATUS_LABELS,
  formatDate,
} from '@/lib/format';

/** The audience a campaign of a template of each scope asks (packages/domain › AUDIENCES_OF_SCOPE). */
const AUDIENCE_OF_SCOPE: Record<string, string> = {
  teaching: 'teaching_teachers',
  class: 'class_coordinators',
  person: 'people',
};
const STAFF_ROLES_HIDDEN = new Set(['guardian', 'student']);

/**
 * The delivery campaigns of the students' office (DOC-4): a template of the school, who hands it
 * in, a deadline. The documents arrive here inside the register, never by email; each campaign
 * has its dashboard of who handed in, who is late, whose was sent back.
 */
export default function DeliveryCampaignsPage() {
  const { call } = useSession();
  const { data, error, reload } = useLoad(
    async () => ({
      campaigns: await call('/delivery-campaigns', { schema: z.array(DeliveryCampaignSchema) }),
      templates: await call('/document-templates?status=active', {
        schema: z.array(DocumentTemplateSummarySchema),
      }),
    }),
    [call],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const open = data.campaigns.filter((c) => c.status === 'open');
  const waiting = open.reduce(
    (n, c) => n + c.counts.pending + c.counts.overdue + c.counts.returned,
    0,
  );
  const overdue = open.reduce((n, c) => n + c.counts.overdue, 0);

  return (
    <>
      <PageHead
        title="Consegne dei documenti"
        subtitle="Chi deve consegnare quale documento e entro quando: arriva qui, nel registro, non per email"
        aside={
          <div className="stats">
            <Stat label="Consegne aperte" value={open.length} />
            <Stat
              label="Documenti in attesa"
              value={waiting}
              tone={overdue > 0 ? 'red' : waiting > 0 ? 'amber' : undefined}
            />
          </div>
        }
      />
      <Block title="Consegne" hint={`${data.campaigns.length}`}>
        {data.campaigns.length === 0 ? (
          <Empty title="Nessuna consegna.">
            Chiedi un documento con «Nuova consegna»: per esempio il piano di lavoro di ogni
            cattedra entro fine ottobre.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Consegna</th>
                  <th scope="col">Modello</th>
                  <th scope="col">Scadenza</th>
                  <th scope="col">Stato</th>
                  <th scope="col" className="r">
                    Consegnati
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.campaigns.map((c) => {
                  const status = DELIVERY_CAMPAIGN_STATUS_LABELS[c.status];
                  return (
                    <tr key={c.id} className={c.cancellation ? 'cancelled' : undefined}>
                      <th scope="row">
                        <Link href={`/segreteria/consegne/${c.id}`}>{c.title}</Link>
                      </th>
                      <td>{c.templateName}</td>
                      <td className="num">{formatDate(c.deadline)}</td>
                      <td>
                        <span className={`tag ${status?.tone ?? ''}`}>
                          {status?.label ?? c.status}
                        </span>
                      </td>
                      <td className="r num">
                        {c.counts.delivered + c.counts.delivered_late} su {c.counts.total}
                        {c.counts.overdue > 0 ? (
                          <span className="red-text"> · {c.counts.overdue} in ritardo</span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>
      <NewCampaign
        templates={data.templates.filter((t) => AUDIENCE_OF_SCOPE[t.scope])}
        onCreated={() => void reload()}
      />
    </>
  );
}

function NewCampaign({
  templates,
  onCreated,
}: {
  templates: z.infer<typeof DocumentTemplateSummarySchema>[];
  onCreated: () => void;
}) {
  const { call, directory } = useSession();
  const toast = useToast();
  const router = useRouter();
  const [templateId, setTemplateId] = useState<string>(templates[0]?.id ?? '');
  const [deadline, setDeadline] = useState<string | null>(null);
  const template = templates.find((t) => t.id === templateId) ?? null;
  const audience = template ? AUDIENCE_OF_SCOPE[template.scope] : undefined;
  if (templates.length === 0)
    return (
      <Block title="Nuova consegna">
        <p className="empty">
          Nessun modello della scuola per cattedra, classe o persona: prima la presidenza o la
          segreteria prepara il modello del documento.
        </p>
      </Block>
    );
  const classes = directory?.classes ?? [];
  const staff = (directory?.members ?? []).filter((m) => !STAFF_ROLES_HIDDEN.has(m.role));
  const people = [...new Map(staff.map((m) => [m.userId, m])).values()].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, 'it'),
  );

  return (
    <Block title="Nuova consegna" hint="La scadenza proposta dal modello si cambia qui">
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          let id = '';
          const ok = await toast.run(async () => {
            id = (
              await call('/delivery-campaigns', {
                method: 'POST',
                schema: CreatedResponseSchema,
                body: {
                  templateId,
                  title: String(f.get('title') ?? ''),
                  note: String(f.get('note') ?? '') || undefined,
                  audience,
                  classGroupIds: f.getAll('classGroupIds').map(String),
                  personIds: f.getAll('personIds').map(String),
                  ...(deadline ? { deadline } : {}),
                },
              })
            ).id;
          }, 'Consegna creata');
          if (ok) {
            onCreated();
            router.push(`/segreteria/consegne/${id}`);
          }
        }}
      >
        <SelectField
          label="Modello"
          name="templateId"
          required
          value={templateId}
          onChange={setTemplateId}
          options={templates.map((t) => [t.id, t.name] as const)}
        />
        <label className="field">
          Titolo
          <input name="title" required maxLength={200} defaultValue={template?.name ?? ''} />
        </label>
        <p className="label">Chi consegna: {audience ? DELIVERY_AUDIENCE_LABELS[audience] : '—'}</p>
        {audience === 'people' ? (
          <fieldset className="field">
            <legend>Persone</legend>
            {people.map((m) => (
              <Checkbox key={m.userId} name="personIds" value={m.userId}>
                {m.displayName}
              </Checkbox>
            ))}
          </fieldset>
        ) : (
          <fieldset className="field">
            <legend>Classi (nessuna scelta: tutte quelle del modello)</legend>
            {classes.map((c) => (
              <Checkbox key={c.id} name="classGroupIds" value={c.id}>
                {c.name}
              </Checkbox>
            ))}
          </fieldset>
        )}
        <DateField
          label="Scadenza"
          hint="Vuota: quella che propone il modello per l’anno in corso"
          value={deadline}
          onChange={setDeadline}
        />
        <label className="field">
          Nota per chi consegna (facoltativa)
          <textarea name="note" maxLength={2000} rows={2} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Crea la consegna
        </button>
      </form>
    </Block>
  );
}
