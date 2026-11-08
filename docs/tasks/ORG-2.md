# ORG-2 — Organigramma pubblico in Amministrazione trasparente

- Priorità: P2
- Area: Segreteria digitale › Organigramma e incarichi (`docs/plans/2026-10-27-segreteria-digitale.md`)
- Livello: media
- Chi: Claude (card/org-2)
- File: `apps/api/src/organization/organization.service.ts` (lettura) e la pagina pubblica `apps/web/src/app/scuole/[codice]/trasparenza`
- Esempio: le pagine pubbliche dell'albo (`apps/api/src/albo/public.service.ts`)
- Controllo: un e2e dell'API senza accesso, poi `pnpm check`
- Fatto quando: la versione pubblica dell'organigramma (nomi e incarichi, niente contatti né dati
  oltre il necessario) si legge senza accesso nella sezione giusta di Amministrazione trasparente
  (da verificare: «Organizzazione › Articolazione degli uffici», D.Lgs. 33/2013, art. 13), e la
  presidenza decide quali tipi di incarico pubblicare

Il collegamento di ogni incarico alla sua nomina arriva con COMP-2.

Fatto il 8/11: `organigram` in `GET public/schools/:codice/transparency` (solo nomi e incarichi, nella sezione scelta), scelta della presidenza in `GET`/`POST school/public-organigram-settings` (spento all'inizio) e blocco «Organigramma pubblico» in `/organigramma`; e2e in `apps/api/src/organization/org-2.e2e.test.ts`. Migrazioni 0215 (quattro colonne su `schools`) e 0216 (`GRANT UPDATE`).
