# LEZ-6 — Registro: il genere `lesson_deck` nel cassetto del docente

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Lezioni (registro: API, contratti)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: l'archivio di TOOL-48 (la sua tabella in `packages/db/src/schema/`, il suo modulo in
  `apps/api/src/<area>/`); un modulo nuovo apps/api/src/lesson-decks/ registrato in `apps/api/src/app.module.ts`;
  il file dei contratti della presentazione (LEZ-1); il client generato
- Esempio: `docs/tasks/TOOL-48.md` (versioni solo in aggiunta, codice di conflitto stabile, lettura solo
  dell'autore); la ricetta `.opencode/commands/modulo-api.md`
- Controllo: e2e dell'API (crea, versione nuova, versione vecchia che si unisce da sola, conflitto vero
  rifiutato con l'elenco dei campi, caricamento di un file con `deckId` e `basedOn`, `audit_log`), test RLS
  dell'archivio, `pnpm check`

Una presentazione non ha tabelle sue: si salva nel cassetto del docente di TOOL-48, come genere `lesson_deck`
(decisione 2026-11-21 «Il cassetto del docente», LEZ-21; piano `docs/plans/2026-11-21-lezioni.md` §3 e §5). Dipende da TOOL-48 e LEZ-4. **Non si fa
mentre è in corso TOOL-48 o un'altra migrazione** (AGENTS.md §6).

Fatto quando:

1. Il genere `lesson_deck` è aggiunto in fondo ai generi del cassetto (migrazione rivista e additiva, se il
   genere è un enumerato del database); il contenuto di una versione si valida con lo zod della presentazione.
2. L'API calcola l'impronta con `node:crypto` sulla forma canonica di LEZ-4 e segnala un contenuto identico a
   una versione esistente; un test dice che coincide con quella del browser.
3. **Versione nuova** con il numero della versione di partenza: se nel frattempo ce n'è una più nuova, l'API
   prova `mergeDecks`; senza conflitti salva l'unione e lo dice, con conflitti risponde con il codice stabile
   dell'archivio e l'elenco dei campi.
4. **Caricare un file**: con `deckId` e `basedOn` diventa una versione di quella presentazione con la stessa
   unione; senza, un elemento nuovo. Chi carica è l'autore; le immagini scelte dal docente non cadono mai.
5. Nessun prefisso nuovo degli id: si usano quelli dell'archivio.
