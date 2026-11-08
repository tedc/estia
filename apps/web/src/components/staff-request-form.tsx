import type { LeaveBalance } from '@registro/contracts';
import { PrintPage, PrintSheet } from '@/components/print-sheet';
import { formatDate, ordinal, STAFF_REQUEST_KIND_LABELS } from '@/lib/format';

/** What the printable form of a request says (HYB-9); empty fields are lines to fill by hand. */
export interface StaffRequestFormData {
  applicantName: string;
  kind: string;
  startsOn?: string | null;
  endsOn?: string | null;
  fromSlot?: number | null;
  toSlot?: number | null;
  minutes?: number | null;
  reason?: string | null;
  /** The balance of the person, if known: the line of the kind that has one. */
  balance?: LeaveBalance | null;
}

const TITLES: Record<string, string> = {
  holiday: 'Domanda di ferie',
  illness: 'Comunicazione di assenza per malattia',
  strike: 'Comunicazione di adesione allo sciopero',
  leave: 'Domanda di congedo',
};

const LINE = '______________________';

/** «Domanda di ferie», or «Domanda di permesso …» for the other kinds. */
export function staffRequestFormTitle(kind: string): string {
  return TITLES[kind] ?? `Domanda di ${(STAFF_REQUEST_KIND_LABELS[kind] ?? kind).toLowerCase()}`;
}

/** The balance line of a kind: days of ferie, personal days, minutes of short permits. */
function balanceText(kind: string, balance: LeaveBalance | null | undefined): string | null {
  if (!balance) return null;
  if (kind === 'holiday')
    return `${balance.holidayDays.remaining} giorni di ${balance.holidayDays.allowed} nell’anno scolastico`;
  if (kind === 'personal_permit')
    return `${balance.personalDays.remaining} giorni di ${balance.personalDays.allowed} nell’anno scolastico`;
  if (kind === 'short_permit')
    return `${balance.shortPermitMinutes.remaining} minuti di ${balance.shortPermitMinutes.allowed} nell’anno scolastico`;
  return null;
}

/**
 * The paper form of a request of the personnel (HYB-9), filled in by kind: who asks, the dates,
 * the balance still available, the box for the signature of who asks and the one of who decides
 * (only a notice for an illness or a strike, which need no decision). Printed with `printSheet()`;
 * once signed and handed in, the office records it in «Ferie e permessi».
 */
export function StaffRequestFormSheet({
  school,
  form,
}: {
  school: string;
  form: StaffRequestFormData;
}) {
  const silent = form.kind === 'illness' || form.kind === 'law_104_permit';
  const notice = form.kind === 'illness' || form.kind === 'strike';
  const period =
    form.startsOn && form.endsOn && form.startsOn !== form.endsOn
      ? `dal ${formatDate(form.startsOn)} al ${formatDate(form.endsOn)}`
      : form.startsOn
        ? formatDate(form.startsOn)
        : `dal ${LINE} al ${LINE}`;
  const hours = form.fromSlot
    ? `${ordinal(form.fromSlot)}${form.toSlot && form.toSlot !== form.fromSlot ? `–${ordinal(form.toSlot)}` : ''} ora`
    : null;
  const balance = balanceText(form.kind, form.balance);
  const rows = [
    ['who', 'Richiedente', form.applicantName || LINE],
    ['kind', 'Che cosa chiede', STAFF_REQUEST_KIND_LABELS[form.kind] ?? form.kind],
    ['period', 'Periodo', period],
    ...(hours ? [['hours', 'Ore', hours]] : []),
    ...(form.kind === 'short_permit'
      ? [['minutes', 'Minuti da recuperare', form.minutes ? String(form.minutes) : LINE]]
      : []),
    ...(silent ? [] : [['reason', 'Motivo', form.reason || LINE]]),
    ...(balance ? [['balance', 'Ancora disponibili', balance]] : []),
  ];
  return (
    <PrintSheet>
      <PrintPage
        school={school}
        title={staffRequestFormTitle(form.kind)}
        subtitle="Al dirigente scolastico"
        columns={['Voce', 'Dati']}
        signature={false}
        rows={rows.map(([key, label, value]) => ({ key: key ?? '', cells: [label, value] }))}
      >
        {silent ? (
          <p>
            Per la malattia e i permessi della L. 104/1992 non si scrive il motivo: la scuola non
            deve conoscerlo.
          </p>
        ) : null}
        <p style={{ marginTop: 24 }}>
          Consegnata il {LINE} · Firma del richiedente {LINE}
        </p>
        {notice ? (
          <p style={{ marginTop: 24 }}>
            Presa d’atto: la segreteria il {LINE} · Firma {LINE}
          </p>
        ) : (
          <p style={{ marginTop: 24 }}>
            Decisione: accolta ☐ respinta ☐ · Motivo {LINE}
            <br />
            Il {LINE} · Firma di chi decide (dirigente, DSGA o vicario su delega) {LINE}
          </p>
        )}
        <p className="label">Protocollo: {LINE}</p>
      </PrintPage>
    </PrintSheet>
  );
}
