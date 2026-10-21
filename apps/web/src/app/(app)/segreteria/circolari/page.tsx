import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function CircularsPage() {
  return (
    <ComingSoon
      title="Circolari"
      summary="Dalla bozza alla firma del dirigente, al protocollo e alla pubblicazione, con la presa visione."
      items={[
        'Bozza con destinatari, allegati e scadenze',
        'Firma del dirigente e numero progressivo',
        'Protocollo in uscita registrato alla pubblicazione',
        'Pubblicazione anche all’albo online',
        'Chi ha letto e chi manca, con il sollecito',
      ]}
    />
  );
}
