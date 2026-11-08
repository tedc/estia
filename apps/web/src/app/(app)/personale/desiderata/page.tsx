'use client';

import { CalendarCheckIcon } from '@phosphor-icons/react';
import { type MyTimetableWishes, MyTimetableWishesSchema } from '@registro/contracts';
import Link from 'next/link';
import type { FormEvent } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { formatDate, formatInstant, WEEKDAYS } from '@/lib/format';

const NONE = 'none';

/**
 * The teacher's wishes (desiderata) for the timetable (ORA-5): written while the school takes
 * them, until the deadline the presidenza set; then, on the published timetable, met or not and why.
 */
export default function MyWishesPage() {
  const { year, error: yearError, loading } = useCurrentYear();
  if (yearError) return <ErrorNote error={yearError} />;
  if (loading) return <Loading />;
  if (!year)
    return (
      <>
        <PageHead title="Desiderata per l’orario" />
        <Empty title="Nessun anno scolastico.">
          La segreteria deve prima creare l’anno scolastico.
        </Empty>
      </>
    );
  return <Wishes schoolYearId={year.id} yearName={year.label} />;
}

function Wishes({ schoolYearId, yearName }: { schoolYearId: string; yearName: string }) {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call(`/timetable-generator/my-wishes?schoolYearId=${schoolYearId}`, {
        schema: MyTimetableWishesSchema,
      }),
    [call, schoolYearId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const slot = (name: string) => {
      const v = String(f.get(name) ?? NONE);
      return v === NONE ? null : Number(v);
    };
    const ok = await toast.run(
      () =>
        call('/timetable-generator/my-wishes', {
          method: 'POST',
          body: {
            schoolYearId,
            freeDayAmong: f.getAll('freeDayAmong').map(Number),
            startFrom: slot('startFrom'),
            endBy: slot('endBy'),
          },
        }),
      'Desiderata inviati',
    );
    if (ok) void reload();
  }

  return (
    <>
      <PageHead
        crumbs={<Link href="/personale">Sportello del personale</Link>}
        title="Desiderata per l’orario"
        subtitle={`Anno ${yearName}: giorno libero, ingresso e uscita. Contano dopo le regole delle classi, se la scuola li accoglie.`}
      />
      <div className="cols">
        <Block title="I miei desiderata" hint={windowHint(data)}>
          {!data.accepts ? (
            <Empty title="Quest’anno la scuola non accoglie i desiderata.">
              Se hai ore in un’altra scuola o un part time, dillo alla segreteria: quelle contano
              sempre.
            </Empty>
          ) : data.week ? (
            <WishesForm data={data} week={data.week} onSubmit={save} />
          ) : (
            <Empty title="La settimana della scuola non è ancora impostata.">
              Puoi scrivere i desiderata quando la presidenza ha impostato giorni e ore.
            </Empty>
          )}
        </Block>
        <Block
          title="Nell’orario pubblicato"
          hint={
            data.published
              ? `In vigore dal ${formatDate(data.published.publishedFrom)}`
              : 'Nessun orario pubblicato'
          }
        >
          <Outcomes data={data} />
        </Block>
      </div>
    </>
  );
}

function windowHint(data: MyTimetableWishes): string {
  if (!data.accepts) return 'Non accolti';
  if (!data.open) return `Si scrivevano fino al ${formatDate(data.deadline ?? '')}`;
  return data.deadline ? `Si scrivono fino al ${formatDate(data.deadline)}` : 'Aperti';
}

function WishesForm({
  data,
  week,
  onSubmit,
}: {
  data: MyTimetableWishes;
  week: NonNullable<MyTimetableWishes['week']>;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const w = data.wishes;
  const slots = Array.from({ length: week.slots }, (_, i) => i + 1);
  const disabled = !data.open;
  return (
    <form className="form" onSubmit={onSubmit} style={{ marginTop: 8 }}>
      {disabled ? (
        <p className="callout" role="status">
          La scadenza è passata: i desiderata restano quelli inviati. Per cambiarli chiedi alla
          presidenza.
        </p>
      ) : null}
      {data.kinds.includes('free_day') ? (
        <fieldset className="field">
          <legend>
            Giorno libero, fra questi
            {data.minFreeDays > 1 ? ` (scegline almeno ${data.minFreeDays})` : ''}
          </legend>
          <div className="form-row">
            {week.days.map((d) => (
              <Checkbox
                key={d}
                name="freeDayAmong"
                value={String(d)}
                defaultChecked={w?.freeDayAmong.includes(d) ?? false}
                disabled={disabled}
              >
                {WEEKDAYS[d]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="form-row">
        {data.kinds.includes('start_from') ? (
          <SelectField
            label="Ingresso dalla"
            name="startFrom"
            disabled={disabled}
            defaultValue={w?.startFrom ? String(w.startFrom) : NONE}
            options={[
              [NONE, 'Nessun desiderata'],
              ...slots.slice(1).map((s) => [String(s), `${s}ª ora`] as const),
            ]}
          />
        ) : null}
        {data.kinds.includes('end_by') ? (
          <SelectField
            label="Uscita entro la"
            name="endBy"
            disabled={disabled}
            defaultValue={w?.endBy ? String(w.endBy) : NONE}
            options={[
              [NONE, 'Nessun desiderata'],
              ...slots.slice(0, -1).map((s) => [String(s), `${s}ª ora`] as const),
            ]}
          />
        ) : null}
      </div>
      {w?.sentAt ? <p className="label">Inviati il {formatInstant(w.sentAt)}.</p> : null}
      {disabled ? null : (
        <div>
          <button type="submit" className="btn accent">
            <CalendarCheckIcon aria-hidden="true" /> Invia i desiderata
          </button>
        </div>
      )}
    </form>
  );
}

function Outcomes({ data }: { data: MyTimetableWishes }) {
  const p = data.published;
  if (!p)
    return (
      <Empty title="L’orario non è ancora pubblicato.">
        Quando la presidenza pubblica l’orario generato, qui vedi quali desiderata sono stati
        accolti.
      </Empty>
    );
  if (p.outcomes.length === 0)
    return (
      <Empty title="Nessun desiderata in questo orario.">
        L’orario è stato generato senza tuoi desiderata: quelli scritti dopo contano dalla prossima
        bozza.
      </Empty>
    );
  return (
    <Scroll style={{ marginTop: 8 }}>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Desiderata</th>
            <th scope="col">Esito</th>
          </tr>
        </thead>
        <tbody>
          {p.outcomes.map((o) => (
            <tr key={o.kind}>
              <th scope="row">{o.label}</th>
              <td>
                {o.met ? (
                  <span className="tag green">Accolto</span>
                ) : (
                  <>
                    <span className="tag amber">Non accolto</span> {o.reason}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}
