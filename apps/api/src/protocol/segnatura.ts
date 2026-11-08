import { type ProtocolDirection, protocolSegnatura, type SegnaturaCodes } from '@registro/domain';
import { todayInItaly } from '../common/access';

/** What of an entry the segnatura carries, as the register keeps it. */
export interface SegnaturaEntry {
  number: number;
  registeredAt: Date;
  direction: ProtocolDirection;
  subject: string;
  classificationCode: string;
  documentSha256: string | null;
}

/** The codes an entry was registered with: all three, or none (a check of the database). */
export function entryCodes(row: {
  segnaturaIpaCode: string | null;
  segnaturaAooCode: string | null;
  segnaturaRegisterCode: string | null;
}): SegnaturaCodes | null {
  const ipaCode = row.segnaturaIpaCode;
  const aooCode = row.segnaturaAooCode;
  const registerCode = row.segnaturaRegisterCode;
  return ipaCode && aooCode && registerCode ? { ipaCode, aooCode, registerCode } : null;
}

/**
 * The segnatura of an entry with the codes it was registered with (PROT-7): the stamp and the
 * Segnatura.xml, both null for an entry registered before the school wrote its codes. The date
 * is the day of registration in Italy. Codes that do not pass the check give no segnatura rather
 * than a wrong one.
 */
export function segnaturaOf(
  codes: SegnaturaCodes | null,
  entry: SegnaturaEntry,
): { segnatura: string | null; segnaturaXml: string | null } {
  if (!codes) return { segnatura: null, segnaturaXml: null };
  const result = protocolSegnatura({
    ...codes,
    number: entry.number,
    registeredOn: todayInItaly(entry.registeredAt),
    direction: entry.direction,
    subject: entry.subject,
    classificationCode: entry.classificationCode,
    documentSha256: entry.documentSha256,
  });
  return result.ok
    ? { segnatura: result.text, segnaturaXml: result.xml }
    : { segnatura: null, segnaturaXml: null };
}
