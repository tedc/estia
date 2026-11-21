# TOOL-42 — Registro: l'assente dell'ultimo minuto dal cruscotto delle supplenze

- Priorità: P1
- Area: Personale › Supplenze (registro)
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/supplenze/page.tsx` (blocco «Docente assente senza assenza
  registrata»: si sceglie un docente e si nomina a mano con `POST /substitutions`, senza candidati e senza
  registrare l'assenza), `apps/api/src/cover/cover.controller.ts` (`POST /staff-absences`, riga 43: nessuna
  pagina della web lo chiama), `apps/api/src/cover/cover.service.ts`, la domanda di carta di HYB-9
  `apps/web/src/app/(app)/segreteria/personale/paper-requests-block.tsx`
- Esempio: nel vecchio strumento, teachers-table: src/app.js (`assenteOggi`), solo il codice; nel registro la
  domanda «su carta» di HYB-9 (`POST staff-requests/paper`)
- Controllo: e2e dell'API in `apps/api/src/cover/` (assenza registrata dal cruscotto, in `audit_log`, annullabile
  con motivo; poi le sue ore nel cruscotto con i candidati), e2e della web, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. È il lavoro dentro il registro (decisione 2026-11-21): lo
strumento da solo tiene le assenze nel suo file e non ne ha bisogno. Oggi una malattia comunicata per telefono
alle 7:50 entra nel cruscotto solo dopo la domanda di carta in «Personale» (HYB-9) in più passi; la scorciatoia del cruscotto nomina
a mano, senza candidati né anticipazioni, e l'assenza non resta scritta.

Fatto quando:

1. Nel cruscotto la presidenza segna un docente assente oggi (tutto il giorno o alcune ore) con la ricerca di
   TOOL-41: l'assenza si registra con `POST /staff-absences` (autore, data, `audit_log`), e le sue ore
   entrano subito fra quelle da coprire con candidati, anticipazioni, entrate e uscite.
2. L'assenza registrata così si collega dopo alla domanda (o al modulo di carta di HYB-9) quando arriva, senza
   doppioni; se non arriva resta visibile alla segreteria come «da regolarizzare».
3. Si annulla con motivo, non si cancella (regola d'oro 2); le supplenze già nominate su quelle ore restano
   atti e si annullano a parte.
4. Il blocco di oggi «senza assenza registrata» resta per i casi in cui l'assenza non si vuole registrare, con
   la stessa lista di candidati.
