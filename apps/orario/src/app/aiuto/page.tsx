import { HelpPage } from '@registro/tool-kit/react';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Aiuto' };

export default function Help() {
  return (
    <HelpPage>
      <p>
        «Orario» prepara l’orario della scuola nel browser, senza account: i dati che scrivi, il
        generatore, l’orario da ritoccare, stampare ed esportare. Le regole sono le stesse del
        generatore del registro. Per provarlo: «Carica un esempio» (una scuola inventata).
      </p>
      <h2>I passi</h2>
      <ol>
        <li>
          <strong>Dati e vincoli</strong>: la settimana (giorni, ore del mattino e del pomeriggio),
          i plessi, le classi, le materie, i laboratori e le palestre, i docenti, le cattedre con le
          ore settimanali. Oppure importa i fogli delle cattedre e dei docenti da «Fogli e file»
          (CSV o Excel, come li esportano i registri).
        </li>
        <li>
          <strong>Vincoli rigidi</strong>, che l’orario non viola mai: le ore e i giorni in cui un
          docente non c’è, il massimo di ore al giorno e di ore buche, le ore di fila di un
          laboratorio, un’aula mai a due classi insieme, le ore libere per cambiare plesso.
        </li>
        <li>
          <strong>Preferenze</strong>, rispettate quando si può: i desiderata (giorno libero,
          ingresso, uscita), poche ore buche, materie distribuite nella settimana. Il tipo di scuola
          decide quanto pesa ciascuna.
        </li>
        <li>
          <strong>Genera</strong>: la ricerca gira in un processo a parte, la pagina resta usabile;
          si ferma ai tentativi o al tempo massimo che scegli. Il resoconto dice che cosa non torna.
        </li>
        <li>
          <strong>Orario</strong>: per classe, docente o aula. In una classe scegli due ore per
          scambiarle: lo scambio è rifiutato, con il motivo, se rompe una regola rigida. Le ore
          bloccate restano dove sono quando generi di nuovo.
        </li>
        <li>
          <strong>Stampa</strong> l’orario di ogni classe, docente o aula, una pagina ciascuno, ed
          <strong> esporta</strong> il foglio <code>classe;giorno;ora;materia;docente</code> che il
          registro e altri programmi importano.
        </li>
      </ol>
      <h2>Con il registro</h2>
      <p>
        Collegato al registro, chi prepara l’orario in segreteria legge le cattedre, i docenti e i
        desiderata dell’anno e manda l’orario come <strong>bozza</strong>: il registro la controlla
        con le sue regole, e diventa l’orario in vigore solo quando la presidenza la pubblica. I
        nomi dei docenti che arrivano dal registro restano nella pagina: non vanno nel file né nella
        copia del browser.
      </p>
    </HelpPage>
  );
}
