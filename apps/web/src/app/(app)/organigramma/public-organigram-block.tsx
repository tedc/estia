'use client';

import {
  PublicOrganigramSettingsSchema,
  STAFF_ASSIGNMENT_KINDS,
  TransparencySectionSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { Checkbox, SelectField } from '@/components/fields';
import { PublicLink } from '@/components/public-link';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { STAFF_ASSIGNMENT_KIND_LABELS } from '@/lib/format';

type Kind = (typeof STAFF_ASSIGNMENT_KINDS)[number];

/**
 * What of the organigram Amministrazione trasparente shows (ORG-2): the presidenza turns it on,
 * chooses the kinds of assignment and the section. Only names and assignments go public.
 */
export function PublicOrganigramBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const edit = can.presidenza;
  const { data, error, reload } = useLoad(
    () => call('/school/public-organigram-settings', { schema: PublicOrganigramSettingsSchema }),
    [call],
  );
  // The sections of the school, when this person may read them; otherwise the current one only.
  const { data: sections } = useLoad(
    () =>
      call('/transparency/sections', { schema: z.array(TransparencySectionSchema) }).catch(
        () => [],
      ),
    [call],
  );

  return (
    <Block title="Organigramma pubblico" hint="Amministrazione trasparente, D.Lgs. 33/2013">
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = {
              published: f.get('published') === 'on',
              leadership: f.get('leadership') === 'on',
              kinds: f.getAll('kinds').map(String) as Kind[],
              sectionSlug: String(f.get('sectionSlug') ?? data.sectionSlug),
            };
            const ok = await toast.run(
              () => call('/school/public-organigram-settings', { method: 'POST', body }),
              'Organigramma pubblico salvato',
            );
            if (ok) void reload();
          }}
        >
          <Checkbox name="published" defaultChecked={data.published} disabled={!edit}>
            Pubblica l’organigramma nella pagina pubblica della scuola
          </Checkbox>
          <Checkbox name="leadership" defaultChecked={data.leadership} disabled={!edit}>
            Con il dirigente, il vicario e il DSGA
          </Checkbox>
          <fieldset className="field">
            <legend>Incarichi da pubblicare</legend>
            <div className="form-row" style={{ flexWrap: 'wrap' }}>
              {STAFF_ASSIGNMENT_KINDS.map((k) => (
                <Checkbox
                  key={k}
                  name="kinds"
                  value={k}
                  defaultChecked={data.kinds.includes(k)}
                  disabled={!edit}
                >
                  {STAFF_ASSIGNMENT_KIND_LABELS[k] ?? k}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          <SelectField
            label="Sezione di Amministrazione trasparente"
            name="sectionSlug"
            defaultValue={data.sectionSlug}
            disabled={!edit}
            options={sectionOptions(sections ?? [], data.sectionSlug)}
          />
          <p className="label">
            Escono solo i nomi e gli incarichi in corso: mai recapiti, date o altri dati. Gli
            incarichi non scelti restano visibili solo al personale.
          </p>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit}
          >
            Salva
          </button>
        </form>
      )}
      {data?.published ? <PublicLink page="trasparenza" /> : null}
    </Block>
  );
}

function sectionOptions(
  sections: z.infer<typeof TransparencySectionSchema>[],
  current: string,
): (readonly [string, string])[] {
  const active = sections
    .filter((s) => !s.cancellation)
    .map((s) => [s.slug, `${s.title} (${s.slug})`] as const);
  return active.some(([slug]) => slug === current) ? active : [[current, current], ...active];
}
