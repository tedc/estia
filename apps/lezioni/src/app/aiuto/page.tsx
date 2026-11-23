import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';
import { WALL_KEYS } from '../../canvas/keys';
import { REGIA_KEYS } from '../../regia/keys';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Lezioni» prepara, proietta e consegna le lezioni a slide. Oggi ci sono l’editor («Scrivi»),
        la tela della proiezione con i suoi tre temi, l’anteprima, la Regia e la Stampa; il
        salvataggio nel registro arriva con le prossime schede.
      </p>
      <h2>Scrivi</h2>
      <ul>
        <li>
          Intestazione (titolo, tipo, materia, anno, filo rosso, sommario, compiti, preset), poi una
          slide per volta: sezione, mossa, minuti, testo, punti chiave, scheda, immagini, note,
          risorse e pausa. Sopra il modulo la miniatura è il muro: se dice «Troppo lunga», accorcia.
        </li>
        <li>
          Ogni modifica resta in questo browser; «Salva su file» (o su Google Drive) tiene la
          lezione fuori dal browser. «Apri un file di lezione» legge anche i file di un agente o di
          arthistory.
        </li>
        <li>
          Un’immagine ha sempre la didascalia (il soggetto: è il testo alternativo). Senza licenza e
          base legale si salva e si proietta, ma «Da sistemare» scrive «Serve per pubblicare».
        </li>
        <li>
          «Da sistemare» elenca i consigli del preset e ciò che serve per pubblicare: ogni voce
          porta al suo campo. La barra del tempo dice la durata a parole; la striscia del ritmo
          segna ▴ le mosse in cui la classe lavora e ! le mosse passive di troppo.
        </li>
        <li>
          «Nascondi» tiene la slide nel file ma non sul muro; «Ritira» la toglie, e «Rimettila» la
          riporta al suo posto.
        </li>
      </ul>
      <h2>Tasti di Scrivi</h2>
      <p>Nessun tasto di un solo carattere: dentro i campi si scrive e basta.</p>
      <table>
        <thead>
          <tr>
            <th scope="col">Tasto</th>
            <th scope="col">Che cosa fa</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>Alt</kbd>+<kbd>↓</kbd>
            </td>
            <td>Sposta su o giù la slide che ha il fuoco nell’elenco</td>
          </tr>
        </tbody>
      </table>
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
      <h2>Stampa</h2>
      <p>
        In classe i telefoni sono vietati: le pause si rispondono su carta. «Stampa» (da Scrivi, o
        dall’anteprima per la lezione inventata) fa tre fogli, e il PDF lo fa il browser con «Salva
        come PDF». Tutto sta nell’indirizzo, così lo stesso link ristampa lo stesso foglio.
      </p>
      <ul>
        <li>
          <strong>Dispensa</strong>, per gli studenti: titolo, scheda, immagini e testo di studio
          delle slide scelte (senza sceglierne nessuna escono tutte), e i crediti delle immagini in
          fondo. Mai le note della Regia, il parlato, le domande previste o le pagine del libro. Le
          immagini senza licenza o base legale non si stampano: restano in classe.
        </li>
        <li>
          <strong>Scaletta</strong>, per te: titolo, sezione, mossa e minuti di ogni slide, con il
          totale.
        </li>
        <li>
          <strong>Foglio delle risposte</strong>, per la classe: solo i numeri delle pause, con A,
          B, C da barrare o le righe per scrivere. Le domande sono sulla lavagna; i numeri sono
          quelli della Regia («Pausa 2» è la seconda slide con una pausa).
        </li>
      </ul>
      <p>La pagina Stampa non ha tasti di un solo carattere.</p>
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
