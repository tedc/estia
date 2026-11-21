# TOOL-49 — «Verifica» dentro il registro salva nel registro: elenco, cartelle, duplica, niente Drive

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Verifica
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: `apps/verifica/src/app/workspace.tsx` (`useGateway`: dentro il registro con `sessionClient` di
  `packages/tool-kit`, ma la prova si salva ancora con il `SavePanel`), `apps/verifica/src/register-gateway.ts`
  (`sessionGateway`, oggi agenda, iscritti, scala, voti e allegato), `apps/verifica/src/tool.ts`
  (`NEXT_PUBLIC_REGISTER_SESSION_API_URL`), `packages/tool-kit/src/react/save-panel.tsx`,
  `packages/tool-kit/src/react/use-tool-document.ts`, `apps/verifica/src/work.ts`, l'archivio di TOOL-48
- Esempio: l'elenco del vecchio `tools/verifiche/apps/web/src/components/Elenco.tsx` (aspetto e gesti, non il
  salvataggio); l'allegato della prova di oggi in `apps/verifica/src/register-gateway.ts` (`POST /attachments`)
- Controllo: test di `apps/verifica` (con il registro sessione finto: elenco, salva una versione, conflitto di
  versione, duplica, modello), e2e `apps/verifica/e2e/verifica.e2e.ts` in modalità sessione con
  `apps/verifica/e2e/fake-register.ts`, controllo axe, poi `pnpm check`

Dalla decisione 2026-11-21: dentro il registro lo strumento lavora sui dati e sul salvataggio del registro. Oggi
«Verifica» dentro legge agenda, classe e scala con la sessione, ma la prova resta un documento per volta nel
browser, su file o nel Drive (`SavePanel`): il docente che lavora nel registro ha le sue prove fuori dal registro.
Va dopo TOOL-48 (tabella e API). L'elenco è lo stesso componente che TOOL-18 userà da solo, con un'altra sorgente.

Fatto quando:

1. **Dentro il registro** (sessione attiva) lo strumento apre sull'**elenco delle prove** del docente
   dall'archivio del registro: titolo, cartella, classe, numero di esercizi, ultima modifica; ricerca, filtri per
   cartella e classe, «Nuova prova», «Apri», «Duplica», «Ritira» (con motivo, dialogo accessibile di
   `packages/ui`).
2. **Salva** fa una versione nuova nell'archivio (anche ⌘S, TOOL-27); un conflitto di versione lo dice e offre
   di riaprire l'ultima o di salvare come prova nuova. La copia nel browser resta solo come protezione delle
   modifiche non ancora salvate nel registro, con l'avviso di oggi.
3. **Niente pannello del Drive** e niente «Salva su file» come salvataggio dentro il registro: resta «Scarica»
   come esportazione (il `.json` per chi lo porta nello strumento da solo) e la stampa.
4. **Modelli**: una prova segnata come modello; «Nuova prova da un modello» ne fa una copia con seme nuovo.
5. **Dalla verifica in agenda**: scelta la verifica, «Allega come prova della verifica» usa la versione salvata
   nell'archivio (TOOL-48 punto 5) al posto del file caricato a mano; i voti restano come oggi (TOOL-29, TOOL-7).
6. Da solo lo strumento resta com'è (browser, file, Drive): nessun cambio di comportamento senza la sessione.
