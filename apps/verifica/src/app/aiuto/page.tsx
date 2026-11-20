import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Verifica» compone il foglio della verifica (anche in versione leggibile per DSA), lo stampa
        e aiuta a correggerlo; i voti vanno al registro come proposte, che il docente conferma. Il
        compositore arriva con la prossima versione.
      </p>
    </HelpPage>
  );
}
