'use client';

import {
  BODY_KINDS,
  DeliberationSettingsSchema,
  PUBLIC_REGISTER_ELIGIBLE_KINDS,
} from '@registro/contracts';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { BODY_KIND_LABELS } from '@/lib/format';

const kindsOf = (form: FormData, name: string) =>
  form.getAll(name).map(String) as (typeof BODY_KINDS)[number][];

/**
 * The school's regulations of the collegial bodies: which must meet with every member, what a
 * tie does, how blank ballots count in a secret vote (DEL-1), and which registers of deliberations the whole staff reads (CONF-8). The register
 * suggests the boards and the councils; the presidenza decides.
 */
export function DeliberationSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/deliberation-settings', { schema: DeliberationSettingsSchema }),
    [call],
  );
  const edit = can.presidenza;

  return (
    <Block title="Organi collegiali" hint="Dal regolamento della scuola">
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
              allMembersFor: kindsOf(f, 'allMembersFor'),
              tieRule: String(f.get('tieRule')),
              blankBallotsRule: String(f.get('blankBallotsRule')),
              publicRegisterFor: kindsOf(f, 'publicRegisterFor'),
            };
            const ok = await toast.run(
              () => call('/school/deliberation-settings', { method: 'POST', body }),
              'Regole degli organi salvate',
            );
            if (ok) void reload();
          }}
        >
          <fieldset className="field">
            <legend>Registri delle delibere che legge tutto il personale</legend>
            <div className="form-row" style={{ flexWrap: 'wrap' }}>
              {PUBLIC_REGISTER_ELIGIBLE_KINDS.map((k) => (
                <Checkbox
                  key={k}
                  name="publicRegisterFor"
                  value={k}
                  defaultChecked={data.publicRegisterFor?.includes(k)}
                  disabled={!edit}
                >
                  {BODY_KIND_LABELS[k] ?? k}
                </Checkbox>
              ))}
            </div>
            <p className="label">
              Gli altri registri li leggono i componenti dell’organo e la segreteria; quello del GLO
              resta sempre riservato ai componenti, perché riguarda la salute di uno studente. Gli
              atti del consiglio d’istituto vanno comunque pubblicati all’albo (D.Lgs. 297/1994,
              art. 43).
            </p>
          </fieldset>
          <fieldset className="field">
            <legend>Organi validi solo con tutti i componenti presenti</legend>
            <div className="form-row" style={{ flexWrap: 'wrap' }}>
              {BODY_KINDS.map((k) => (
                <Checkbox
                  key={k}
                  name="allMembersFor"
                  value={k}
                  defaultChecked={data.allMembersFor.includes(k)}
                  disabled={!edit}
                >
                  {BODY_KIND_LABELS[k] ?? k}
                </Checkbox>
              ))}
            </div>
            <p className="label">Gli altri deliberano con la metà più uno dei componenti.</p>
          </fieldset>
          <SelectField
            label="In caso di parità"
            name="tieRule"
            defaultValue={data.tieRule}
            disabled={!edit}
            options={[
              ['chair_prevails', 'Prevale il voto del presidente'],
              ['rejected', 'La proposta è respinta'],
            ]}
          />
          <p className="label">
            Vale per il voto palese: nel voto segreto la parità respinge sempre.
          </p>
          <SelectField
            label="Nel voto segreto, le schede bianche"
            name="blankBallotsRule"
            defaultValue={data.blankBallotsRule ?? 'not_counted'}
            disabled={!edit}
            options={[
              ['not_counted', 'Non contano, come gli astenuti'],
              ['counted', 'Contano tra i voti espressi'],
            ]}
          />
          <p className="label">
            Se contano, una proposta passa solo con più favorevoli che contrari e schede bianche
            insieme. Le schede nulle non contano mai.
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
    </Block>
  );
}
