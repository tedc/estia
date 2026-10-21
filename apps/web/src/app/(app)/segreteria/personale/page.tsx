import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function StaffDeskPage() {
  return (
    <ComingSoon
      title="Sportello del personale"
      summary="Ferie, permessi e assenze del personale, con le ore scoperte da coprire."
      items={[
        'Richieste di ferie e permessi con approvazione',
        'Assenze del personale e ore scoperte',
        'Scioperi e assemblee sindacali con le adesioni',
      ]}
    />
  );
}
