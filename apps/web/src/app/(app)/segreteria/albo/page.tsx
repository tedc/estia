import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function NoticeBoardPage() {
  return (
    <ComingSoon
      title="Albo online"
      summary="Gli atti pubblicati per il tempo previsto dalla legge."
      items={[
        'Pubblicazione con data di inizio e fine',
        'Ritiro e annullamento motivati',
        'Archivio storico',
      ]}
    />
  );
}
