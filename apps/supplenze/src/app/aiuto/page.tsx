import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Supplenze» aiuta chi copre le assenze del giorno: chi è assente, quali ore restano
        scoperte, chi può coprirle, nell’ordine scelto dalla scuola e con il motivo accanto al nome.
        Le regole sono le stesse del cruscotto del registro.
      </p>
      <h2>Il giorno</h2>
      <ul>
        <li>
          Con le frecce cambi giorno; «Oggi» torna a oggi. Se la scuola ha più plessi, scegli il
          plesso: si vedono le sue classi e i docenti che insegnano lì o non hanno classi.
        </li>
        <li>
          <strong>Assenti</strong>: scegli il docente e le ore (o tutto il giorno), poi «Segna
          assente». La «×» sul nome lo toglie, con le scelte fatte per le sue ore. Il motivo
          dell’assenza non si scrive mai.
        </li>
        <li>
          <strong>Classi fuori</strong> (uscita, stage, viaggio): i loro docenti in quelle ore sono
          liberi e vengono proposti per primi tra chi non costa ore in più.
        </li>
        <li>
          <strong>Ore da coprire</strong>: per ogni ora i docenti liberi, il migliore per primo. Fai
          clic sul nome e conferma con «Sì». L’ora passa tra quelle coperte; «Togli» la rimette da
          coprire. Un’ora senza nessuno è in colore pieno; un’ora «contesa» ha più classi da coprire
          che docenti liberi. Dove la scuola lo permette ci sono anche l’anticipo e l’entrata o
          l’uscita della classe.
        </li>
        <li>
          <strong>Copia</strong> mette il riepilogo negli appunti; <strong>Stampa</strong> stampa
          l’elenco; <strong>Foglio firme</strong> stampa il foglio da far firmare (le ore ancora
          scoperte restano vuote, da scrivere a mano), che puoi anche esportare per un foglio di
          calcolo; <strong>Foglio per i collaboratori</strong> stampa chi arriva in quale classe e
          aula, senza i nomi degli assenti.
        </li>
      </ul>
      <h2>I file della scuola</h2>
      <p>
        L’<strong>orario</strong> è un CSV con le colonne <code>classe</code>, <code>giorno</code>,{' '}
        <code>ora</code>, <code>materia</code>, <code>docente</code> (le stesse dell’importazione
        del registro), e se vuoi <code>durata</code> (minuti), <code>sostegno</code> («sì» per le
        ore di sostegno in compresenza) e <code>aula</code>. Il docente è un codice che resta uguale
        tutto l’anno, per esempio l’email della scuola.
      </p>
      <p>
        I <strong>dati della scuola</strong> sono un file JSON con <code>formato</code>{' '}
        «estia-supplenze-scuola» e <code>versione</code> 1: nomi dei docenti, plessi e aule delle
        classi, tipi di ore a disposizione nell’ordine della scuola e le ore di ciascuno, ordine dei
        criteri, anticipi ed entrate o uscite, minuti da recuperare, supplenze già fatte nel mese,
        orari delle campanelle e, se vuoi, le assenze e le classi fuori dei giorni. Nella prima
        pagina puoi scaricare i due file di esempio per vedere come sono fatti; in «Dati e criteri
        della scuola» esporti quelli che stai usando.
      </p>
      <p>I dati di esempio sono inventati: nomi, classi e ore non sono di nessuna scuola.</p>
    </HelpPage>
  );
}
