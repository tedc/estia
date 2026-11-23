# TOOL-56 — Il cassetto: appunti del docente

- Priorità: P2
- Area: Registro › Cassetto del docente (genere `note`)
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: il cassetto di TOOL-48 (la sua tabella in `packages/db/src/schema/`, il suo modulo in
  `apps/api/src/<area>/`, i suoi contratti in `packages/contracts/src/`); una schermata nuova in
  `apps/web/src/app/(app)/`; il client generato
- Esempio: TOOL-48 (`apps/api/src/drawer/`: versioni solo in aggiunta, ritiro con motivo, codice di conflitto stabile,
  lettura solo dell'autore); la ricetta `.opencode/commands/nuova-schermata.md`; il confine della decisione
  2026-11-21 «Il cassetto del docente» in `docs/decisions.md`
- Controllo: e2e dell'API (crea, versione nuova, conflitto rifiutato, ritira con motivo, `audit_log`, un campo
  per uno studente rifiutato dallo zod), e2e della schermata con `expectAccessible` di `apps/web/e2e/fixtures.ts`
  (l'avviso si vede e si legge con il lettore di schermo), `pnpm check`

Dalla decisione 2026-11-21 «Il cassetto del docente»: nel cassetto il docente tiene anche i suoi appunti di
didattica, per preparare una lezione o dopo (che cosa spiegare, che cosa è andato, che cosa cambiare). Sono
appunti sulla didattica, **mai sugli studenti**: un appunto che nomina uno studente è un dato personale di un
minore e resta fuori dal cassetto (TOOL-57). Dipende da TOOL-48.

Fatto quando:

1. Il genere `note` è aggiunto in fondo ai generi del cassetto (migrazione rivista e additiva, se il genere è un
   enumerato del database); il contenuto di una versione si valida con uno zod suo: titolo, testo, collegamento
   facoltativo.
2. **Collegamento facoltativo** a una classe, a una cattedra o a un argomento di una lezione (un elemento
   `lesson_deck` del cassetto): solo id, nessun dato copiato. **Nessun campo per uno studente**: lo zod rifiuta
   chiavi sconosciute.
3. **Editor** semplice (testo con titoli ed elenchi), elenco degli appunti con ricerca e filtro per collegamento,
   versione nuova a ogni salvataggio, ritiro con motivo; il conflitto di versione dice che cosa è cambiato.
4. **Avviso visibile** nell'editor, sempre: «Qui scrivi appunti sulla didattica. Non scrivere nomi né notizie
   sugli studenti.» Con il testo in italiano, contrasto AA e un ruolo che il lettore di schermo annuncia.
5. Nessun testo degli appunti nei log (`docs/rules/privacy-ai.md`: id sì, testi liberi no); nessun appunto va a un
   modello AI in questa scheda.
