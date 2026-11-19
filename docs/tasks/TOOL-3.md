# TOOL-3 — La pagina «Strumenti» del registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: media
- Chi: —
- File: la pagina `/strumenti` di PRV-2 (`apps/web/src/app/(app)/strumenti/page.tsx`, `apps/web/src/components/client-grants.tsx`), i client della scuola in `apps/web/src/app/(app)/segreteria/parametri/client-access-block.tsx` e `apps/api/src/client-access/`
- Esempio: `/strumenti` di PRV-2 (proposte da confermare e accessi dati)
- Controllo: test della web sull'elenco, un e2e della pagina, poi `pnpm check`

Fatto quando: `/strumenti` elenca gli strumenti della scuola (Verifica, Supplenze, Orario e quelli che la
scuola aggiunge) con a cosa servono, il link per aprirli, se la scuola li ha registrati e se il docente ha
dato l'accesso (scope in parole, «Revoca»); sotto restano le proposte da confermare. L'elenco è un dato del
registro, non fisso nella pagina.
