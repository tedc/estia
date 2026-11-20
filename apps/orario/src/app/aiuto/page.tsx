import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Orario» prepara l’orario della scuola: classi, materie, cattedre, ore e vincoli, poi un
        orario proposto da stampare o da mandare al registro, dove una persona lo adotta. Il
        generatore arriva con la prossima versione.
      </p>
    </HelpPage>
  );
}
