# SCR-W22 — Elenco dei moduli e consensi della scuola

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: una pagina nuova `apps/web/src/app/(app)/segreteria/moduli/page.tsx` e la voce in
  `navigation()` di `apps/web/src/components/shell.tsx` (con la sua icona)
- Endpoint: `GET /consent-forms` (`ConsentFormSummarySchema`: modulo con `total`, `accepted`,
  `refused`, `pending`; tutti per l'amministrazione, i propri per un docente) e
  `GET /consent-forms/:id/status` (per classe e per studente)
- Mockup: —
- Esempio: `apps/web/src/app/(app)/segreteria/albo/page.tsx` (elenco con stato e filtro)
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: la tabella mostra titolo, tipo (`CONSENT_KIND_LABELS`), versione, scadenza e
  risposte (accettati, rifiutati, in attesa su totale), con «Ritirato» per un modulo annullato;
  aprendo un modulo si vedono le classi e gli studenti con la risposta; stato vuoto che dice
  come si invia un modulo; nessun errore di axe
