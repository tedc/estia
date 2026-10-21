import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function TeacherDocumentsPage() {
  return (
    <ComingSoon
      title="I miei documenti"
      summary="Piano di lavoro, programma svolto, relazione finale e documento del 15 maggio."
      items={[
        'Piano di lavoro per classe e materia, con gli argomenti dal registro',
        'Programma svolto generato dalle lezioni firmate',
        'Relazione finale',
        'Documento del 15 maggio per le quinte',
      ]}
    />
  );
}
