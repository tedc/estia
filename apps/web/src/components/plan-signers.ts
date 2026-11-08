import type { PlanSigner, StudentPlan } from '@registro/contracts';
import { formatDate } from '@/lib/format';
import { signedInRegisterText } from './print-sheet';

/** How the family signs a kind of plan, as the school chose (HYB-6). */
export const CHANNEL_TEXT: Record<string, string> = {
  both: 'Nel registro o su carta.',
  register: 'Nel registro.',
  paper: 'Su carta.',
};

export type PlanSignatureStatus = NonNullable<StudentPlan['signatureStatus']>;

/** «1 di 2: da firmare.», under the school's rule for when a version is signed. */
export function signedText(status: PlanSignatureStatus): string {
  if (status.expectedCount === 0) return 'Nessun genitore registrato per lo studente.';
  return `${status.signedCount} di ${status.expectedCount}: ${status.signed ? 'firmato' : 'da firmare'}.`;
}

/** «firmato nel registro il …», «firmato su carta il …», «non ancora». */
export function signerText(signer: PlanSigner): string {
  if (signer.where === 'register' && signer.at) return signedInRegisterText(signer.at);
  if (signer.where === 'paper' && signer.at) return `firmato su carta il ${formatDate(signer.at)}`;
  return 'non ancora';
}

/** The signer's name; the student is marked as such. */
export function signerName(signer: PlanSigner): string {
  const name = signer.displayName ?? (signer.role === 'student' ? 'Lo studente' : 'Genitore');
  return signer.role === 'student' ? `${name} (studente)` : name;
}
