'use client';

import {
  type RolloverPlanResponse,
  RolloverPlanSchema,
  RolloverResultSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { addDays } from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Scroll, Stat } from './ui';
import type { SchoolYear } from './use-year';

/**
 * The passage to the next year: the API proposes classes and moves from the final outcomes
 * (promoted, repeating, graduating); the office checks the preview, then confirms.
 */
export function Rollover({ year, onDone }: { year: SchoolYear; onDone: () => void }) {
  const { call } = useSession();
  const toast = useToast();
  const next = Number(year.label.slice(0, 4)) + 1;
  const [form, setForm] = useState({
    label: `${next}/${String(next + 1).slice(2)}`,
    startsOn: `${next}-09-01`,
    endsOn: `${next + 1}-08-31`,
  });
  const [plan, setPlan] = useState<RolloverPlanResponse | null>(null);
  const [busy, setBusy] = useState(false);

  async function preview() {
    setBusy(true);
    try {
      setPlan(
        await call(`/school-years/${year.id}/rollover/preview`, {
          method: 'POST',
          body: form,
          schema: RolloverPlanSchema,
        }),
      );
    } catch (e) {
      toast.error(e);
    }
    setBusy(false);
  }

  async function confirm() {
    setBusy(true);
    try {
      const r = await call(`/school-years/${year.id}/rollover`, {
        method: 'POST',
        body: form,
        schema: RolloverResultSchema,
      });
      toast.ok(`Anno ${form.label} creato: ${r.classes} classi, ${r.enrollments} iscrizioni`);
      setPlan(null);
      onDone();
    } catch (e) {
      toast.error(e);
    }
    setBusy(false);
  }

  return (
    <Block
      title="Passaggio al nuovo anno"
      hint={`Dall’anno ${year.label}, dopo gli scrutini finali`}
    >
      <div className="form" style={{ marginTop: 12 }}>
        <div className="form-row">
          <label className="field">
            Nuovo anno
            <input
              value={form.label}
              pattern="\d{4}/\d{2}"
              onChange={(e) => {
                setForm({ ...form, label: e.target.value });
                setPlan(null);
              }}
            />
          </label>
          <label className="field">
            Dal
            <input
              type="date"
              value={form.startsOn}
              min={addDays(year.endsOn, 1)}
              onChange={(e) => {
                setForm({ ...form, startsOn: e.target.value });
                setPlan(null);
              }}
            />
          </label>
          <label className="field">
            Al
            <input
              type="date"
              value={form.endsOn}
              onChange={(e) => {
                setForm({ ...form, endsOn: e.target.value });
                setPlan(null);
              }}
            />
          </label>
        </div>
        <div className="actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void preview()}>
            Anteprima del passaggio
          </button>
          <button
            type="button"
            className="btn accent"
            disabled={busy || !plan || plan.pending.length > 0}
            onClick={() => void confirm()}
          >
            Conferma il passaggio
          </button>
        </div>
      </div>
      {plan ? (
        <div className="stack" style={{ marginTop: 16 }}>
          <div className="stats">
            <Stat label="Classi nuove" value={plan.classes.length} />
            <Stat
              label="Studenti che passano"
              value={plan.moves.filter((m) => !m.repeats).length}
            />
            <Stat label="Ripetono" value={plan.moves.filter((m) => m.repeats).length} />
            <Stat label="Diplomati" value={plan.graduating.length} />
            <Stat
              label="Senza esito"
              value={plan.pending.length}
              tone={plan.pending.length ? 'red' : undefined}
            />
          </div>
          {plan.pending.length > 0 ? (
            <p className="callout red">
              Il passaggio si fa quando tutti hanno l’esito finale. Mancano:{' '}
              {plan.pending.map((p) => `${p.studentName} (${p.fromClass})`).join(', ')}.
            </p>
          ) : null}
          <Scroll style={{ maxHeight: 360 }}>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Studente</th>
                  <th scope="col">Da</th>
                  <th scope="col">A</th>
                </tr>
              </thead>
              <tbody>
                {plan.moves.map((m) => (
                  <tr key={m.studentId}>
                    <th scope="row">{m.studentName}</th>
                    <td>{m.fromClass}</td>
                    <td>
                      {m.toClass}
                      {m.repeats ? (
                        <span className="tag amber" style={{ marginLeft: 6 }}>
                          Ripete
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        </div>
      ) : null}
    </Block>
  );
}
