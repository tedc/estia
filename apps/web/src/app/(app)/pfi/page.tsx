import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function PfiPage() {
  return (
    <ComingSoon
      title="PFI dei miei tutorati"
      summary="Il progetto formativo individuale degli studenti dei professionali di cui sei tutor."
      items={[
        'Bilancio personale iniziale',
        'Competenze per asse: livello di partenza e obiettivo',
        'Personalizzazione con le ore usate nel biennio',
        'Condivisione con la famiglia e approvazione del consiglio',
        'Revisioni annuali',
      ]}
    />
  );
}
