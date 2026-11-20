import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Supplenze» aiuta chi copre le assenze del giorno: chi è assente, chi è a disposizione, chi
        sostituisce chi, con i criteri della scuola; le proposte vanno al registro, dove una persona
        le conferma. Il cruscotto arriva con la prossima versione.
      </p>
    </HelpPage>
  );
}
