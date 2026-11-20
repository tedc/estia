'use client';

import type { ReactNode } from 'react';
import { useTool } from './tool';
import { ToolFrame } from './tool-frame';

/**
 * The help page of a tool: what is the same in every tool (saving, the register, printing), then
 * what the tool adds (`children`).
 */
export function HelpPage({ children }: { children?: ReactNode }) {
  const tool = useTool();
  return (
    <ToolFrame current="help">
      <article className="tool-doc">
        <h1 className="tool-title">Aiuto: {tool.name}</h1>
        {children}
        <h2>Salvare il lavoro</h2>
        <ul>
          <li>
            <strong>Nel browser</strong>: ogni modifica resta in questo browser, su questo computer.
            Se il browser cancella i suoi dati, la copia sparisce.
          </li>
          <li>
            <strong>Su file</strong>: «Salva su file» scarica un file JSON con la versione dello
            strumento; «Apri un file» lo riapre, anche su un altro computer. Un file di una versione
            più vecchia si apre aggiornato.
          </li>
          {tool.config.googleClientId ? (
            <li>
              <strong>Su Google Drive</strong>: «Entra con Google» chiede il permesso di vedere solo
              i file che lo strumento crea o che apri con lui (permesso <code>drive.file</code>
              ), niente altro del tuo Drive.
            </li>
          ) : null}
        </ul>
        <p>
          Finché c’è l’avviso «Modifiche non salvate su file», il lavoro è solo nel browser: il
          browser chiede conferma prima di chiudere la pagina.
        </p>
        <h2>Collegare il registro</h2>
        {tool.config.register ? (
          <p>
            «Collega il registro» apre il registro della scuola: entri con il tuo accesso e dici sì
            ai permessi che lo strumento chiede. Lo strumento riceve un accesso che vale solo in
            questa scheda e finisce alla scadenza scelta dalla scuola; «Scollega» lo chiude subito.
            Puoi revocarlo anche dal registro, in «Strumenti collegati». Lo strumento propone, la
            decisione resta tua nel registro.
          </p>
        ) : (
          <p>
            Questa copia non è collegata a un registro: chi la pubblica può indicarne uno nella
            configurazione (vedi la guida nel repository).
          </p>
        )}
        <h2>Stampare</h2>
        <p>
          Ogni foglio dello strumento si stampa dal browser (Ctrl+P o ⌘P), anche in PDF: vale per
          chi lavora su carta.
        </p>
        <h2>Tastiera e lettori di schermo</h2>
        <p>
          Tutto si usa con la tastiera (Tab, Invio, frecce, Esc per chiudere le finestre). Segnalare
          un problema di accessibilità alla scuola è un diritto (AgID).
        </p>
      </article>
    </ToolFrame>
  );
}

/**
 * The privacy page: what the tool keeps and where, plainly, for the teacher and for the school's
 * data protection officer. The same for every tool, plus what the tool itself keeps (`keeps`).
 */
export function PrivacyPage() {
  const tool = useTool();
  return (
    <ToolFrame current="privacy">
      <article className="tool-doc">
        <h1 className="tool-title">Privacy: {tool.name}</h1>
        <p>
          {tool.name} funziona nel tuo browser. Non ha account, non ha un database e non manda i
          tuoi dati a server di Estia: chi pubblica questa pagina serve solo i file dello strumento.
        </p>
        <h2>Che cosa tiene lo strumento</h2>
        <ul>
          {tool.keeps.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <h2>Dove</h2>
        <ul>
          <li>
            Nel <strong>browser</strong> (memoria locale di questo computer), finché non la
            cancelli: «Nuovo» la sostituisce, i dati del sito nelle impostazioni del browser la
            tolgono.
          </li>
          <li>
            Nei <strong>file</strong> che scarichi: sono tuoi, li conservi come ogni altro documento
            di lavoro.
          </li>
          {tool.config.googleClientId ? (
            <li>
              Nel tuo <strong>Google Drive</strong>, solo se scegli «Entra con Google»: il permesso
              è <code>drive.file</code> (solo i file dello strumento). Lo script di Google si carica
              solo in quel momento; il trattamento di Google segue le sue condizioni e quelle che la
              scuola ha con Google.
            </li>
          ) : null}
        </ul>
        {tool.config.register ? (
          <>
            <h2>Il registro della scuola</h2>
            <p>
              Se colleghi il registro, i nomi e i dati arrivano dal registro al momento e restano in
              questa pagina: non vanno nei file né nel browser. L’accesso dello strumento vale solo
              in questa scheda e ogni sua chiamata è registrata nel registro. Titolare del
              trattamento è la scuola: per i tuoi diritti (GDPR, artt. 15-22) scrivi alla scuola o
              al suo responsabile della protezione dei dati.
            </p>
          </>
        ) : null}
        <h2>Niente tracciamento</h2>
        <p>Nessun cookie di profilazione, nessuna statistica di terzi, nessuna pubblicità.</p>
      </article>
    </ToolFrame>
  );
}
