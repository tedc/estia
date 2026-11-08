'use client';

import { ClipboardTextIcon } from '@phosphor-icons/react';
import {
  type CompensationBudget,
  CompensationReportSettingsSchema,
  REPORT_HOUR_ROUNDINGS,
  REPORT_SOURCES,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { REPORT_HOUR_ROUNDING_LABELS, REPORT_SOURCE_LABELS } from '@/lib/format';

type Line = CompensationBudget['funds'][number]['lines'][number];
type Rounding = (typeof REPORT_HOUR_ROUNDINGS)[number];

/** «Incontri degli sportelli, Ore eccedenti di supplenza» or «Nessuna». */
export function reportSourcesText(sources: readonly string[]): string {
  return sources.length === 0
    ? 'Nessuna'
    : sources.map((s) => REPORT_SOURCE_LABELS[s] ?? s).join(', ');
}

/**
 * What the register knows that a line pays, as the school decided in its bargaining (COMP-4):
 * the reports of the appointments on the line are then proposed from it.
 */
export function ReportSourcesDialog({
  line,
  onClose,
  onDone,
}: {
  line: Line;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const chosen = new FormData(e.currentTarget).getAll('source').map(String);
    const ok = await toast.run(
      () =>
        call(`/compensation/lines/${line.id}/report-sources`, {
          method: 'POST',
          body: { reportSources: REPORT_SOURCES.filter((s) => chosen.includes(s)) },
        }),
      'Voce aggiornata',
    );
    if (ok) onDone();
  }

  return (
    <Dialog title={`Ore dal registro: «${line.title}»`} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <fieldset className="field">
          <legend>Che cosa paga questa voce, fra ciò che il registro conosce</legend>
          {REPORT_SOURCES.map((s) => (
            <Checkbox
              key={s}
              name="source"
              value={s}
              defaultChecked={line.reportSources.includes(s)}
            >
              {REPORT_SOURCE_LABELS[s] ?? s}
            </Checkbox>
          ))}
        </fieldset>
        <p className="label">
          Chi ha una nomina su questa voce trova il rendiconto già proposto con le date; lo corregge
          prima di inviarlo. Lo decide la contrattazione d’istituto.
        </p>
        <button type="submit" className="btn accent">
          Salva
        </button>
      </form>
    </Dialog>
  );
}

/** How the minutes the register knows become whole hours in the proposed reports. */
export function ReportSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/compensation-report-settings', { schema: CompensationReportSettingsSchema }),
    [call],
  );
  const [rounding, setRounding] = useState<Rounding | null>(null);
  useEffect(() => setRounding(data ? data.hourRounding : null), [data]);
  const edit = can.has('compensation.manage');
  const changed = data !== null && rounding !== null && rounding !== data.hourRounding;

  return (
    <Block
      title="Rendiconti proposti dal registro"
      hint="Le ore che il registro propone a chi rendiconta, per le voci che le pagano"
      action={
        edit && changed ? (
          <button
            type="button"
            className="btn small accent"
            onClick={async () => {
              if (
                await toast.run(
                  () =>
                    call('/school/compensation-report-settings', {
                      method: 'POST',
                      body: { hourRounding: rounding },
                    }),
                  'Scelta salvata',
                )
              )
                void reload();
            }}
          >
            Salva
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {rounding === null ? (
        error ? null : (
          <Loading rows={1} />
        )
      ) : (
        <div className="form" style={{ marginTop: 8 }}>
          <SelectField
            label="Minuti in ore intere"
            value={rounding}
            onChange={setRounding}
            disabled={!edit}
            options={REPORT_HOUR_ROUNDINGS.map(
              (r) => [r, REPORT_HOUR_ROUNDING_LABELS[r] ?? r] as const,
            )}
          />
          <p className="label" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <ClipboardTextIcon size={16} aria-hidden="true" />
            Che cosa paga ogni voce si sceglie con «Ore dal registro» nella sua riga.
          </p>
        </div>
      )}
    </Block>
  );
}
