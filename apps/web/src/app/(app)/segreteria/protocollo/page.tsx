import { ComingSoon } from '@/components/coming-soon';

/** Waiting for its API: see docs/gaps.md. */
export default function RegistryPage() {
  return (
    <ComingSoon
      title="Protocollo"
      summary="Il registro di protocollo informatico in entrata e in uscita."
      items={[
        'Registrazione con titolario e classificazione',
        'Collegamento ai documenti e alle circolari',
        'Registro giornaliero',
      ]}
    />
  );
}
