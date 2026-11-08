# PERS-9 — Graduatorie d'istituto e convocazioni dei supplenti

- Priorità: P1
- Area: Segreteria digitale › Personale
- Livello: difficile (migrazione, dati personali, regole di legge)
- Chi: —
- File: un modulo nuovo `staff-hiring` in `apps/api/src`; schermata `apps/web/src/app/(app)/segreteria/convocazioni/page.tsx`
- Esempio: le importazioni con anteprima di `apps/api/src/secretariat/` e
  `apps/web/src/app/(app)/segreteria/importa/page.tsx`
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: la segreteria importa le graduatorie d'istituto (per classe di concorso o profilo,
  fascia e posizione) da un file con anteprima; sceglie un posto (ore, dal, al, motivo) e convoca i
  primi aspiranti in ordine per email, con scadenza; registra accettazioni e rinunce; l'accettazione
  crea il contratto nel fascicolo (PERS-8), il protocollo, l'account con l'invito (SCR-W21) e la
  cattedra; tutto resta in `audit_log`

Da verificare: il formato dei file delle graduatorie scaricabili dal SIDI e le regole di
scorrimento (ordine di fascia, completamenti, ripresa delle rinunce).

**Fatto il 8/11:** modulo `apps/api/src/staff-hiring` (importazione delle graduatorie con anteprima, posti, convocazione in ordine di fascia e posizione con le regole della scuola in `GET`/`POST /school/hiring-settings`, risposte; l'accettazione crea account con invito, contratto, protocollo VII.1 e cattedra), email delle convocazioni dal worker, schermata `/segreteria/convocazioni`. Migrazioni 0204-0205; punti da verificare in `docs/decisions.md` (8/11, PERS-9).
