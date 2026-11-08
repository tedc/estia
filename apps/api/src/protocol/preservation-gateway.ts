import { randomUUID } from 'node:crypto';
import type { AppConfig } from '../config';

/**
 * The conservatore (sistema di conservazione, Linee guida AgID 2021) that receives the daily
 * register of protocol (PROT-1). The registro hands it one package per day: the CSV of the
 * register and its SHA-256; the conservatore answers with the id of the package it took in
 * (rapporto di versamento) or refuses it. The real driver (the conservatore the school or the
 * ministry chooses) is still to be written; the `fake` one keeps nothing.
 */
export interface PreservationPackage {
  /**
   * The id of the delivery in the registro: a real driver must pass it as the idempotency key,
   * so that sending again after a lost answer does not preserve the same day twice.
   */
  reference: string;
  schoolId: string;
  date: string;
  filename: string;
  content: Buffer;
  sha256: string;
}

export type PreservationOutcome =
  | { accepted: true; packageId: string }
  | { accepted: false; reason: string };

export interface PreservationGateway {
  /** Stored with each delivery as its channel. */
  readonly name: string;
  /** Whether a delivery goes through it; `none` leaves only the deliveries made by hand. */
  readonly available: boolean;
  /** Whether a refusal may be simulated (development and tests only). */
  readonly simulates: boolean;
  send(
    pkg: PreservationPackage,
    options?: { simulateRefusal?: boolean },
  ): Promise<PreservationOutcome>;
}

/** Development and tests: every package is accepted with a `FAKE-` id, unless told to refuse. */
export class FakePreservationGateway implements PreservationGateway {
  readonly name = 'fake';
  readonly available = true;
  readonly simulates = true;
  readonly received: PreservationPackage[] = [];

  async send(
    pkg: PreservationPackage,
    options: { simulateRefusal?: boolean } = {},
  ): Promise<PreservationOutcome> {
    if (options.simulateRefusal)
      return { accepted: false, reason: 'Pacchetto rifiutato dal conservatore (simulazione).' };
    this.received.push(pkg);
    return { accepted: true, packageId: `FAKE-${pkg.date}-${randomUUID().slice(0, 8)}` };
  }
}

/** No conservatore linked (`PRESERVATION_DRIVER=none`): the office records what it sends by hand. */
export class NoPreservationGateway implements PreservationGateway {
  readonly name = 'none';
  readonly available = false;
  readonly simulates = false;

  async send(): Promise<PreservationOutcome> {
    return { accepted: false, reason: 'Nessun conservatore collegato al registro.' };
  }
}

export function createPreservationGateway(config: AppConfig): PreservationGateway {
  if (config.PRESERVATION_DRIVER === 'fake') return new FakePreservationGateway();
  return new NoPreservationGateway();
}
