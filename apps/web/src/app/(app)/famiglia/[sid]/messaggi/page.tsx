import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function FamilyMessagesPage() {
  return (
    <ComingSoon
      title="Messaggi"
      summary="Scrivere ai docenti e alla segreteria, negli orari stabiliti dalla scuola."
      items={[
        'Conversazioni con i docenti della classe',
        'Risposte della segreteria',
        'Orari in cui si può scrivere',
      ]}
    />
  );
}
