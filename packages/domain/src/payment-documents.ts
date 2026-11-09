/**
 * The printable pagoPA notice («Avviso di pagamento», PagoPA S.p.A. specifications) and the
 * receipt of a paid notice: who the creditor is, the code and the QR code families pay with.
 * The creditor is the school's choice (name, codice fiscale, CBILL code, contacts); the format of
 * the QR code is pagoPA's.
 */

/** What the school says about itself as a creditor; null fields are not set yet. */
export interface CreditorSettings {
  /** The name printed on the notice; null = the school's own name. */
  creditorName: string | null;
  /** The codice fiscale of the school (11 digits): without it no notice is printed. */
  creditorTaxCode: string | null;
  /** The CBILL code of the school for home banking (5 characters), if it has one. */
  cbillCode: string | null;
  /** Contacts of the payments office printed on the notice. */
  creditorInfo: string | null;
}

export const DEFAULT_CREDITOR_SETTINGS: CreditorSettings = {
  creditorName: null,
  creditorTaxCode: null,
  cbillCode: null,
  creditorInfo: null,
};

export interface Creditor {
  name: string;
  taxCode: string;
  cbillCode: string | null;
  info: string | null;
}

export type CreditorCheck =
  | { ok: true; creditor: Creditor }
  | { ok: false; reason: 'creditor_missing' };

/** The creditor of the school's notices, or why a notice cannot be printed yet. */
export function creditorOf(settings: CreditorSettings, schoolName: string): CreditorCheck {
  if (!settings.creditorTaxCode) return { ok: false, reason: 'creditor_missing' };
  return {
    ok: true,
    creditor: {
      name: settings.creditorName?.trim() || schoolName,
      taxCode: settings.creditorTaxCode,
      cbillCode: settings.cbillCode,
      info: settings.creditorInfo,
    },
  };
}

export type CreditorTaxCodeCheck =
  | { ok: true; taxCode: string }
  | { ok: false; reason: 'creditor_tax_code_invalid' };

/**
 * The codice fiscale of a school is numeric, 11 digits (spaces ignored). The check digit is not
 * verified: the code is copied from the school's own documents (docs/decisions.md).
 */
export function checkCreditorTaxCode(value: string): CreditorTaxCodeCheck {
  const taxCode = value.replace(/\s+/g, '');
  return /^\d{11}$/.test(taxCode)
    ? { ok: true, taxCode }
    : { ok: false, reason: 'creditor_tax_code_invalid' };
}

export type CbillCheck =
  | { ok: true; cbillCode: string }
  | { ok: false; reason: 'cbill_code_invalid' };

/** The CBILL code: 5 letters or digits, upper case. */
export function checkCbillCode(value: string): CbillCheck {
  const cbillCode = value.trim().toUpperCase();
  return /^[A-Z0-9]{5}$/.test(cbillCode)
    ? { ok: true, cbillCode }
    : { ok: false, reason: 'cbill_code_invalid' };
}

/** QR code of the notice: level M, at least version 4 (33×33 modules), as pagoPA asks. */
export const PAGOPA_QR = { errorCorrection: 'M', minVersion: 4 } as const;

/**
 * The content of the QR code of a pagoPA notice: `PAGOPA|002|<codice avviso>|<CF ente>|<importo
 * in centesimi>`, what the payment apps (IO, banks, PSP) read to pay it.
 */
export function pagoPaQrPayload(input: {
  noticeCode: string;
  creditorTaxCode: string;
  amountCents: number;
}): string {
  return `PAGOPA|002|${input.noticeCode}|${input.creditorTaxCode}|${Math.round(input.amountCents)}`;
}

/** The notice code as printed, in groups of four digits: `3012 3456 7890 1234 56`. */
export function formatNoticeCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1 ');
}
