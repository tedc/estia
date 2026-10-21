import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function TransparencyPage() {
  return (
    <ComingSoon
      title="Amministrazione trasparente"
      summary="Le sezioni previste dal D.Lgs. 33/2013, aggiornate dalla segreteria."
      items={[
        'Albero delle sezioni obbligatorie',
        'Pubblicazione e aggiornamento dei contenuti',
        'Data dell’ultimo aggiornamento per sezione',
      ]}
    />
  );
}
