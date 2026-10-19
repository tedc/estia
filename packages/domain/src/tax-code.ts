/**
 * Codice fiscale as SPID and CIE send it. SPID uses the ETSI form "TINIT-RSSMRA85T10A562S";
 * CIE sends the bare code. Only the format is checked here (16 characters, letters and digits
 * in the official positions, omocodia letters allowed), not the check character.
 */
const TAX_CODE_PATTERN =
  /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
const ETSI_PREFIX = 'TINIT-';

/** Uppercased bare code, or `null` when the value is not a codice fiscale. */
export function normalizeTaxCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let code = value.trim().toUpperCase();
  if (code.startsWith(ETSI_PREFIX)) code = code.slice(ETSI_PREFIX.length);
  return TAX_CODE_PATTERN.test(code) ? code : null;
}
