import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function FamilyReportCardsPage() {
  return (
    <ComingSoon
      title="Pagelle"
      summary="Le pagelle di fine periodo, dopo la chiusura degli scrutini."
      items={[
        'Voti finali per materia e comportamento',
        'Giudizio e credito scolastico',
        'Scaricabili e firmate dal dirigente',
      ]}
    />
  );
}
