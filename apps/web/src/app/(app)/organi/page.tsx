import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function BodiesPage() {
  return (
    <ComingSoon
      title="Organi collegiali"
      summary="Consigli di classe, collegio dei docenti e dipartimenti, con il verbale scritto durante la seduta."
      items={[
        'Convocazione con ordine del giorno e circolare collegata',
        'Presenze e validità della seduta',
        'Verbale punto per punto, con i dati del registro da inserire',
        'Delibere con favorevoli, contrari e astenuti',
        'Chiusura e firma del verbale',
      ]}
    />
  );
}
