# TOOL-3 — La pagina «Strumenti» del registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: media
- Chi: —
- File: la pagina `/strumenti` di PRV-2 (`apps/web/src/app/(app)/strumenti/page.tsx`, accessi dati in `apps/web/src/components/client-grants.tsx`); i client della scuola in `apps/web/src/app/(app)/segreteria/parametri/client-access-block.tsx` e `apps/api/src/client-access/`
- Esempio: `/strumenti` di PRV-2 (proposte di voto e accessi dati)
- Controllo: test della web sull'elenco, un e2e Playwright della pagina, poi `pnpm check`
- Fatto quando: `/strumenti` elenca in cima gli strumenti (Verifica, Genera orario, Supplenze) con a cosa serve ciascuno, il link per aprirlo da solo, se la scuola ha registrato il suo client e se il docente gli ha dato accesso (con gli scope in parole e il bottone «Revoca» di oggi); sotto restano le proposte da confermare. Chi non ha accesso a uno strumento lo vede spiegato, non nascosto. L'elenco degli strumenti è un dato del registro (nome, indirizzo, scope), non un elenco fisso nella pagina: la scuola aggiunge o toglie i suoi.
