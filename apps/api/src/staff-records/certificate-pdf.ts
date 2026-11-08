import {
  PRIVATE_USE_NOTICE,
  type ServicePeriod,
  type StaffCertificateForm,
  type StaffCertificateKind,
  type StaffCertificateSigner,
  weeklyHoursText,
} from '@registro/domain';
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib';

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

const italian = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** The text in the font's encoding (WinAnsi): characters it lacks become «?», never an error. */
function encodable(font: PDFFont, text: string): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += '?';
    }
  }
  return out;
}

/** The words of `text` in lines no wider than `width`. */
function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(encodable(font, next), size) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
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

/**
 * The certificate of service or the declaration as a PDF on A4 pages: the school, the protocol
 * number, the title, the text (the periods of service, or the declaration), the use, the notice
 * of art. 40 DPR 445/2000, the signer. On paper there is room for the handwritten signature; a
 * digital act carries the school's words in place of it.
 */
export async function certificatePdf(c: CertificateContent): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${c.title}, ${c.person.displayName}`);
  pdf.setLanguage('it-IT');
  pdf.setProducer('Registro elettronico');
  // A fixed date: the same content gives the same document.
  const issued = new Date(`${c.issuedOn}T12:00:00Z`);
  pdf.setCreationDate(issued);
  pdf.setModificationDate(issued);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const left = 56;
  const width = 595.28 - 2 * left;
  let page: PDFPage = pdf.addPage([595.28, 841.89]);
  let y = 790;
  const ensure = (gap: number) => {
    if (y - gap >= 60) return;
    page = pdf.addPage([595.28, 841.89]);
    y = 790;
  };
  const line = (text: string, options: { font?: PDFFont; size?: number; x?: number } = {}) => {
    const font = options.font ?? regular;
    page.drawText(encodable(font, text), {
      x: options.x ?? left,
      y,
      size: options.size ?? 11,
      font,
      color: rgb(0, 0, 0),
    });
  };
  const paragraph = (text: string, size = 11, font = regular) => {
    for (const l of wrap(font, text, size, width)) {
      ensure(size + 5);
      line(l, { size, font });
      y -= size + 5;
    }
  };

  line(c.school.name, { font: bold, size: 14 });
  y -= 16;
  line(`Codice meccanografico ${c.school.ministryCode}`, { size: 9 });
  y -= 22;
  line(`Prot. n. ${c.protocolSignature} del ${italian(c.issuedOn)}`, { size: 10 });
  y -= 34;
  paragraph(c.title.toUpperCase(), 13, bold);
  y -= 14;

  const who = c.person.taxCode
    ? `${c.person.displayName} (codice fiscale ${c.person.taxCode})`
    : c.person.displayName;
  if (c.kind === 'service') {
    paragraph(serviceSentence(who, c.periods, c.issuedOn));
    y -= 6;
    for (const p of c.periods) paragraph(`- ${periodText(p, c.includeHours, c.issuedOn)}`);
    if (c.periods.length === 0) paragraph('- nessun periodo registrato');
  } else {
    paragraph(c.body ?? '');
  }
  y -= 10;
  if (c.purpose) paragraph(`Si rilascia a richiesta dell’interessato per uso: ${c.purpose}.`);
  y -= 6;
  paragraph(PRIVATE_USE_NOTICE, 9);
  y -= 30;
  ensure(80);
  line(`${italian(c.issuedOn)}`);
  line(SIGNER_LABELS[c.signer.role], { x: 330 });
  y -= 16;
  if (c.signer.name) {
    line(c.signer.name, { x: 330 });
    y -= 16;
  }
  if (c.form === 'paper') {
    y -= 18;
    line('______________________________', { x: 330 });
  } else if (c.signatureNote) {
    y -= 4;
    for (const l of wrap(regular, c.signatureNote, 8, width - 274)) {
      line(l, { x: 330, size: 8 });
      y -= 11;
    }
  }
  return pdf.save();
}
