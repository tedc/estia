# ORG-2 — Organigramma pubblico in Amministrazione trasparente

- Priorità: P2
- Area: Segreteria digitale › Organigramma e incarichi (`docs/plans/2026-10-27-segreteria-digitale.md`)
- Livello: media
- Chi: —
- File: `apps/api/src/organization/organization.service.ts` (lettura) e la pagina pubblica `apps/web/src/app/scuole/[codice]/trasparenza`
- Esempio: le pagine pubbliche dell'albo (`apps/api/src/albo/public.service.ts`)
- Controllo: un e2e dell'API senza accesso, poi `pnpm check`
- Fatto quando: la versione pubblica dell'organigramma (nomi e incarichi, niente contatti né dati
  oltre il necessario) si legge senza accesso nella sezione giusta di Amministrazione trasparente
  (da verificare: «Organizzazione › Articolazione degli uffici», D.Lgs. 33/2013, art. 13), e la
  presidenza decide quali tipi di incarico pubblicare

Il collegamento di ogni incarico alla sua nomina arriva con COMP-2.
