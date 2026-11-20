'use client';

import {
  MAD_ORDERS,
  type MadLimits,
  type MadSettings,
  type MadSettingsView,
} from '@registro/contracts';
import { useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { PublicLink } from '@/components/public-link';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block } from '@/components/ui';
import { MAD_ORDER_LABELS } from '@/lib/format';

/** Roles that keep the protocol: who the automatic entries may be registered for (API checks). */
const REGISTRAR_ROLES = new Set([
  'principal',
  'vice_principal',
  'ds_collaborator',
  'secretary',
  'dsga',
  'admin_assistant_students',
  'admin_assistant_staff',
]);
const PRINCIPAL = '__principal__';

/**
 * What the school decides about the messe a disposizione (PERS-10): the public form open or
 * closed, the months they are kept (with the DPO), what is asked, the order the office reads them
 * in, the privacy notice and the declaration, where and for whom they are protocolled. The
 * presidenza changes them; the office reads them.
 */
export function MadSettingsBlock({
  settings,
  onSaved,
}: {
  settings: MadSettingsView;
  onSaved: () => void;
}) {
  const { call, can, directory } = useSession();
  const toast = useToast();
  const { defaults, ...initial } = settings;
  const [choice, setChoice] = useState<MadSettings>(initial);
  const edit = can.presidenza;
  const set = <K extends keyof MadSettings>(key: K, value: MadSettings[K]) =>
    setChoice({ ...choice, [key]: value });
  const changed = JSON.stringify(choice) !== JSON.stringify(initial);
  const registrars = [
    ...new Map(
      (directory?.members ?? [])
        .filter((m) => REGISTRAR_ROLES.has(m.role))
        .map((m) => [m.userId, m.displayName]),
    ),
  ];

  async function save() {
    const ok = await toast.run(
      () => call('/school/mad-settings', { method: 'POST', body: choice }),
      choice.open ? 'Scelte salvate: il modulo pubblico è aperto' : 'Scelte salvate',
    );
    if (ok) onSaved();
  }

  const number = (key: 'retentionMonths' | 'confirmHours' | 'responseHours', label: string) => (
    <label className="field">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={key === 'retentionMonths' ? 120 : 720}
        disabled={!edit}
        value={choice[key]}
        onChange={(e) => set(key, Number(e.target.value))}
      />
    </label>
  );

  const limits = choice.limits ?? defaults.limits;
  const limit = (key: keyof MadLimits, label: string, min: number, max: number) => (
    <label className="field">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        disabled={!edit}
        value={limits[key]}
        onChange={(e) => set('limits', { ...limits, [key]: Number(e.target.value) })}
      />
    </label>
  );

  return (
    <Block
      title="Scelte della scuola"
      hint="Le decide la presidenza, sentito il DPO per conservazione e informativa"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva le scelte
          </button>
        ) : null
      }
    >
      <div className="form" style={{ marginTop: 12 }}>
        <Checkbox checked={choice.open} onChange={(v) => set('open', v)} disabled={!edit}>
          Il modulo pubblico riceve messe a disposizione
        </Checkbox>
        <div className="form-row">
          {number('retentionMonths', 'Mesi di conservazione')}
          {number('confirmHours', 'Ore per confermare l’email')}
          {number('responseHours', 'Ore per rispondere a una convocazione')}
        </div>
        <fieldset className="field">
          <legend>Limiti del giorno del modulo pubblico</legend>
          <p className="label">
            Oltre un limite il modulo risponde «riprova domani» e la segreteria del personale riceve
            un avviso, una volta al giorno.
          </p>
          <div className="form-row">
            {limit('dailySubmissions', 'Messe a disposizione inviate', 1, 10_000)}
            {limit('dailyProtocolEntries', 'Protocollazioni automatiche', 1, 10_000)}
          </div>
          <div className="form-row">
            {limit('dailyUploadKb', 'Curricula caricati (KB in tutto)', 16, 10_000_000)}
            {limit('curriculumMaxKb', 'Dimensione di un curriculum (KB)', 16, 51_200)}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend>Che cosa si chiede</legend>
          <Checkbox
            checked={choice.curriculumRequired}
            onChange={(v) => set('curriculumRequired', v)}
            disabled={!edit}
          >
            Curriculum obbligatorio
          </Checkbox>
          <Checkbox
            checked={choice.birthDateRequired}
            onChange={(v) => set('birthDateRequired', v)}
            disabled={!edit}
          >
            Data di nascita obbligatoria
          </Checkbox>
          <Checkbox
            checked={choice.phoneRequired}
            onChange={(v) => set('phoneRequired', v)}
            disabled={!edit}
          >
            Telefono obbligatorio
          </Checkbox>
        </fieldset>
        <SelectField
          label="Ordine in cui la segreteria le legge"
          disabled={!edit}
          value={choice.order}
          onChange={(v) => set('order', v)}
          options={MAD_ORDERS.map((o) => ({
            value: o,
            label: MAD_ORDER_LABELS[o]?.label ?? o,
            hint: MAD_ORDER_LABELS[o]?.hint,
          }))}
        />
        <div className="form-row">
          <label className="field">
            Classe del titolario
            <input
              disabled={!edit}
              value={choice.protocolClassCode}
              onChange={(e) => set('protocolClassCode', e.target.value)}
              spellCheck={false}
            />
          </label>
          <SelectField
            label="Protocollate a nome di"
            disabled={!edit}
            value={choice.registrarId ?? PRINCIPAL}
            onChange={(v) => set('registrarId', v === PRINCIPAL ? null : (v as never))}
            options={[
              { value: PRINCIPAL, label: 'Il dirigente in carica' },
              ...registrars.map(([id, name]) => ({ value: id, label: name })),
            ]}
          />
        </div>
        <label className="field">
          Dichiarazione da accettare
          <textarea
            rows={3}
            disabled={!edit}
            value={choice.declaration}
            onChange={(e) => set('declaration', e.target.value)}
          />
        </label>
        <label className="field">
          Informativa sulla privacy
          <textarea
            rows={6}
            disabled={!edit}
            value={choice.privacyNotice}
            onChange={(e) => set('privacyNotice', e.target.value)}
          />
        </label>
        {edit &&
        (choice.privacyNotice !== defaults.privacyNotice ||
          choice.declaration !== defaults.declaration) ? (
          <button
            type="button"
            className="btn small ghost"
            style={{ width: 'fit-content' }}
            onClick={() =>
              setChoice({
                ...choice,
                privacyNotice: defaults.privacyNotice,
                declaration: defaults.declaration,
              })
            }
          >
            Torna ai testi suggeriti dal registro
          </button>
        ) : null}
      </div>
      <PublicLink page="mad" />
    </Block>
  );
}
