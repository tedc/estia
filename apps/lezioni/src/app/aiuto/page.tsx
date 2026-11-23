import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';
import { WALL_KEYS } from '../../canvas/keys';
import { REGIA_KEYS } from '../../regia/keys';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Lezioni» prepara, proietta e consegna le lezioni a slide. Oggi ci sono la tela della
        proiezione con i suoi tre temi, l’anteprima e la Regia; l’editor e il salvataggio nel
        registro arrivano con le prossime schede.
      </p>
      <h2>La Regia</h2>
      <ul>
        <li>
          A sinistra «Sul muro adesso» (la tela vera, rimpicciolita: un clic sull’immagine agisce
          sul muro) e «Poi», con la mossa e i minuti; sull’ultima slide il filo rosso e i compiti da
          dire prima di congedarli.
        </li>
        <li>
          A destra «Gobbo · solo per te»: mossa e suggerimento, testo di studio o parlato, In aula,
          Il guizzo, Sul libro, Altre materie, la lettura della scheda, date, approfondimenti, Da
          far esplorare, collegamenti, la pausa con la risposta, Se te lo chiedono.
        </li>
        <li>
          Il tempo della slide e della lezione (parte alla prima azione): oltre il previsto la Regia
          lo scrive, «+2′ oltre». A−/A+ resta per l’aula che scrivi nel campo «Aula», in questo
          browser.
        </li>
        <li>
          «Solo slide» serve con uno schermo solo (la lavagna specchiata): la Regia diventa la
          proiezione pulita; <kbd>S</kbd> o <kbd>Esc</kbd> per tornare.
        </li>
      </ul>
      <h2>Tasti della Regia</h2>
      <p>
        Funzionano solo mentre la Regia ha il fuoco e mai dentro un campo. Quelli di un solo
        carattere si spengono dall’elenco dei tasti (<kbd>?</kbd>).
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Tasto</th>
            <th scope="col">Che cosa fa</th>
          </tr>
        </thead>
        <tbody>
          {REGIA_KEYS.map((k) => (
            <tr key={k.label}>
              <td>
                <kbd>{k.label}</kbd>
              </td>
              <td>{k.what}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
