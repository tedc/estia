import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function PaymentsPage() {
  return (
    <ComingSoon
      title="Pagamenti"
      summary="Contributi, uscite e viaggi pagati con pagoPA."
      items={[
        'Avvisi di pagamento per classe o studente',
        'Stato dei pagamenti dal nodo pagoPA',
        'Ricevute e rendicontazione',
      ]}
    />
  );
}
