import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';
import { WALL_KEYS } from '../../canvas/keys';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Lezioni» prepara, proietta e consegna le lezioni a slide. Oggi c’è la tela della proiezione
        con i suoi tre temi e l’anteprima; la Regia, l’editor e il salvataggio nel registro arrivano
        con le prossime schede.
      </p>
      <h2>La tela</h2>
      <ul>
        <li>
          Ogni slide è disegnata per una tela fissa di 1280×720: la miniatura è la stessa tela
          rimpicciolita, quindi quello che vedi piccolo è il muro.
        </li>
        <li>
          Il testo si adatta ma non scende mai sotto il carattere minimo (corpo 22, titolo 34 punti
          di tela). Se anche così non entra, la miniatura dice «Troppo lunga»: accorcia o dividi la
          slide. Con il testo ingrandito in aula (A+) la slide scorre.
        </li>
        <li>
          Temi: Lavagna, Chiara, Alto contrasto. Niente crediti sotto le foto: stanno nei crediti.
        </li>
      </ul>
      <h2>Tasti della proiezione</h2>
      <p>
        Funzionano solo mentre la proiezione ha il fuoco e mai dentro un campo; chiedono alla Regia,
        che decide. Quelli di un solo carattere si spengono dall’elenco dei tasti (<kbd>?</kbd>).
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Tasto</th>
            <th scope="col">Che cosa fa</th>
          </tr>
        </thead>
        <tbody>
          {WALL_KEYS.map((k) => (
            <tr key={k.label}>
              <td>
                <kbd>{k.label}</kbd>
              </td>
              <td>{k.what}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </HelpPage>
  );
}
