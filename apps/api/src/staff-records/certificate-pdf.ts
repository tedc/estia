import {
  PRIVATE_USE_NOTICE,
  type ServicePeriod,
  type StaffCertificateForm,
  type StaffCertificateKind,
  type StaffCertificateSigner,
  weeklyHoursText,
} from '@registro/domain';
import { italianDate as italian, type Struct, TaggedPdf } from '../common/pdf';

export const QUALIFICATION_LABELS: Record<string, string> = {
  teacher: 'docente',
  religion_teacher: 'docente di religione cattolica',
  principal: 'dirigente scolastico',
  dsga: 'direttore dei servizi generali e amministrativi',
  admin_assistant: 'assistente amministrativo',
  technical_assistant: 'assistente tecnico',
  school_assistant: 'collaboratore scolastico',
  cook: 'cuoco',
  nurse: 'infermiere',
  wardrobe_keeper: 'guardarobiere',
  farm_worker: 'operatore dei servizi agrari',
  other: 'altro profilo',
  school_operator: 'operatore scolastico',
  officer: 'funzionario',
};

export const EMPLOYMENT_LABELS: Record<string, string> = {
  permanent: 'a tempo indeterminato',
  fixed_term_august: 'a tempo determinato fino al 31 agosto',
  fixed_term_june: 'a tempo determinato fino al 30 giugno',
  short_term: 'di supplenza breve e saltuaria',
  other: 'di altro tipo',
};

/**
 * The opening of a certificate of service: it says the person still serves only when the last
 * period has not ended on the day of issue, so a past fixed-term contract is not certified as
 * current service.
 */
export function serviceSentence(
  who: string,
  periods: readonly Pick<ServicePeriod, 'to'>[],
  issuedOn: string,
): string {
  const last = periods[periods.length - 1];
  const serving = last !== undefined && (last.to === null || last.to >= issuedOn);
  const verb = !serving
    ? 'ha prestato servizio'
    : periods.length === 1
      ? 'presta servizio'
      : 'ha prestato e presta servizio';
  const where = periods.length === 1 ? 'nel periodo seguente' : 'nei periodi seguenti';
  return `Si certifica che ${who} ${verb} presso questa istituzione scolastica ${where}:`;
}

const SIGNER_LABELS: Record<StaffCertificateSigner, string> = {
  principal: 'Il Dirigente Scolastico',
  dsga: 'Il Direttore dei Servizi Generali e Amministrativi',
};

/**
 * What a certificate printed, kept with it (`staff_certificates.content`): the PDF is built from
 * this alone, so a copy printed later reads the same as the original.
 */
export interface CertificateContent {
  school: { name: string; ministryCode: string };
  person: { displayName: string; taxCode: string | null };
  kind: StaffCertificateKind;
  form: StaffCertificateForm;
  title: string;
  periods: ServicePeriod[];
  includeHours: boolean;
  /** A declaration: its text, placeholders filled. */
  body: string | null;
  purpose: string | null;
  issuedOn: string;
  protocolSignature: string;
  signer: { role: StaffCertificateSigner; name: string | null };
  /** A digital act: the words in place of the signature. */
  signatureNote: string | null;
}

/** A period as the certificate words it. */
export function periodText(p: ServicePeriod, includeHours: boolean, issuedOn: string): string {
  const until = p.to === null || p.to > issuedOn ? 'in corso' : `al ${italian(p.to)}`;
  const parts = [
    `dal ${italian(p.from)} ${until}`,
    p.qualification ? (QUALIFICATION_LABELS[p.qualification] ?? p.qualification) : null,
    p.employmentKind ? `rapporto ${EMPLOYMENT_LABELS[p.employmentKind] ?? p.employmentKind}` : null,
    p.competitionClass ? `classe di concorso ${p.competitionClass}` : null,
  ];
  if (includeHours) {
    const hours = weeklyHoursText(p.weeklyMinutes);
    if (hours) parts.push(`${hours} settimanali`);
    if (p.partTimePercent < 100) parts.push(`part time al ${p.partTimePercent}%`);
  }
  return parts.filter(Boolean).join(', ');
}

/** The text of the act: the sentence and the periods of service, or the declaration. */
function bodyOf(c: CertificateContent): {
  lead: string | null;
  items: string[] | null;
  paragraphs: string[];
} {
  if (c.kind !== 'service')
    return {
      lead: null,
      items: null,
      paragraphs: (c.body ?? '').split('\n').filter((p) => p.trim()),
    };
  const who = c.person.taxCode
    ? `${c.person.displayName} (codice fiscale ${c.person.taxCode})`
    : c.person.displayName;
  return {
    lead: serviceSentence(who, c.periods, c.issuedOn),
    items:
      c.periods.length === 0
        ? ['nessun periodo registrato']
        : c.periods.map((p) => periodText(p, c.includeHours, c.issuedOn)),
    paragraphs: [],
  };
}

/**
 * The certificate of service or the declaration as a tagged PDF on A4 pages (A11Y-15): the
 * school, the protocol number, the title as heading, the text (the periods of service as a list,
 * or the declaration), the use, the notice of art. 40 DPR 445/2000, the signer. On paper there is
 * room for the handwritten signature; a digital act carries the school's words in place of it.
 * The same content gives the same bytes: the dates of the file are the day of issue.
 */
export async function certificatePdf(c: CertificateContent): Promise<Uint8Array> {
  const pdf = new TaggedPdf({
    title: `${c.title}, ${c.person.displayName}`,
    date: new Date(`${c.issuedOn}T12:00:00Z`),
    margins: { top: 52, bottom: 60, left: 56, right: 56 },
  });
  const { root, doc } = pdf;
  const left = 56;
  const width = 595.28 - 2 * left;
  // Flowing text: each paragraph follows the previous one and goes on a new page when full.
  const paragraph = (parent: Struct, text: string, size = 11, gap = 4) => {
    pdf.ensure(size + 6);
    pdf.text(parent, 'P', text, { x: left, width }, { size, lineGap: 3 });
    doc.y += gap;
  };

  doc.y = 52;
  pdf.text(root, 'P', c.school.name, { x: left, width }, { font: 'bold', size: 14 });
  pdf.text(
    root,
    'P',
    `Codice meccanografico ${c.school.ministryCode}`,
    { x: left, width },
    { size: 9 },
  );
  doc.y += 12;
  pdf.text(
    root,
    'P',
    `Prot. n. ${c.protocolSignature} del ${italian(c.issuedOn)}`,
    { x: left, width },
    { size: 10 },
  );
  doc.y += 24;
  pdf.text(
    root,
    'H1',
    c.title.toUpperCase(),
    { x: left, width },
    { font: 'bold', size: 13, lineGap: 3 },
  );
  doc.y += 12;

  const body = bodyOf(c);
  if (body.lead) paragraph(root, body.lead);
  if (body.items)
    pdf.group(root, 'L', (list) => {
      for (const item of body.items ?? [])
        pdf.group(list, 'LI', (li) => {
          pdf.ensure(17);
          const top = doc.y;
          // The dash is the label of the item, as in a list on paper.
          pdf.text(li, 'Lbl', '-', { x: left, y: top, width: 10 }, { size: 11, lineGap: 3 });
          pdf.text(
            li,
            'LBody',
            item,
            { x: left + 12, y: top, width: width - 12 },
            { size: 11, lineGap: 3 },
          );
          doc.y += 4;
        });
    });
  for (const text of body.paragraphs) paragraph(root, text);
  doc.y += 8;
  if (c.purpose) paragraph(root, `Si rilascia a richiesta dell’interessato per uso: ${c.purpose}.`);
  doc.y += 4;
  paragraph(root, PRIVATE_USE_NOTICE, 9);
  doc.y += 24;
  pdf.ensure(90);

  // The date on the left, the signature block on the right: read in this order.
  const top = doc.y;
  const signX = 330;
  const signWidth = width - (signX - left);
  pdf.text(root, 'P', italian(c.issuedOn), { x: left, y: top, width: 200 }, { size: 11 });
  pdf.group(root, 'Div', (sign) => {
    let y = pdf.text(
      sign,
      'P',
      SIGNER_LABELS[c.signer.role],
      { x: signX, y: top, width: signWidth },
      { size: 11 },
    );
    if (c.signer.name)
      y = pdf.text(sign, 'P', c.signer.name, { x: signX, y, width: signWidth }, { size: 11 });
    // The line for the handwritten signature is decoration.
    if (c.form === 'paper') pdf.rule(y + 28, signX, signX + 170);
    else if (c.signatureNote)
      pdf.text(sign, 'P', c.signatureNote, { x: signX, y: y + 4, width: signWidth }, { size: 8 });
  });
  return pdf.finish();
}
