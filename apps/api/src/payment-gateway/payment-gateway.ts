/**
 * The payment partner (partner tecnologico or intermediario pagoPA) that holds the school's debt
 * positions. The registro never talks to pagoPA directly: it opens a position for a debtor,
 * cancels it, and reads whether it was paid. Only what pagoPA needs crosses this interface.
 */
export interface DebtPosition {
  /** The notice id in the registro: the partner's idempotency key for this position. */
  reference: string;
  schoolId: string;
  /** pagoPA identifies the debtor by codice fiscale; the name is printed on the notice. */
  debtor: { taxCode: string; fullName: string };
  /** The causale, at most 140 characters. */
  description: string;
  amountCents: number;
  dueOn: string;
}

export interface OpenedPosition {
  /** Identificativo Univoco di Versamento. */
  iuv: string;
  /** The 18-digit codice avviso the family pays with. */
  noticeCode: string;
}

export type PositionState =
  | { state: 'open' }
  | { state: 'paid'; paidAt: Date; paymentReference: string }
  | { state: 'cancelled' };

export interface PaymentGateway {
  /** Stored with each notice: an IUV is unique within the driver that issued it. */
  readonly name: string;
  open(position: DebtPosition): Promise<OpenedPosition>;
  /** Cancels an unpaid position; a paid one is refused by the partner. */
  cancel(schoolId: string, iuv: string): Promise<void>;
  state(schoolId: string, iuv: string): Promise<PositionState>;
  /** The positions still open at the partner for a school, with the registro's reference. */
  openPositions(schoolId: string): Promise<{ iuv: string; reference: string }[]>;
}
