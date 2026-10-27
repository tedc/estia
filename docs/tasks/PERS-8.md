# PERS-8 — Fascicolo del dipendente e stato giuridico

- Priorità: P1
- Area: Segreteria digitale › Personale (`docs/plans/2026-10-27-segreteria-digitale.md`)
- Livello: difficile (migrazione, dati personali)
- Chi: —
- File: un modulo nuovo `staff-records` in `apps/api/src`; `packages/db/src/schema/staff-requests.ts`
  (`staff_contracts`); una schermata `apps/web/src/app/(app)/segreteria/personale/[id]/page.tsx`
- Esempio: `staff_contracts` (righe con validità, annullate e mai riscritte) e la scheda della
  segreteria dello studente `apps/web/src/app/(app)/segreteria/studenti/[id]/page.tsx`
- Controllo: i test del modulo, `packages/db/src/rls.test.ts`, poi `pnpm check`
- Fatto quando: la segreteria apre il fascicolo di una persona del personale e vede, con la storia:
  qualifica (docente, profilo ATA, DSGA, DS), tipo di rapporto (tempo indeterminato, determinato
  fino al 30/6 o al 31/8, supplenza breve), classe di concorso, ore settimanali, plesso, data di
  presa di servizio e di cessazione con il motivo, titoli di studio; i documenti del fascicolo sono
  allegati protocollati; ogni modifica è una riga nuova con validità (si annulla, non si riscrive) e
  finisce in `audit_log`; il personale vede il proprio fascicolo in sola lettura

Si estende `staff_contracts` con colonne nuove (migrazione additiva) invece di una seconda tabella dei
contratti. Valori enumerati di qualifica e rapporto in `packages/domain/src/vocabulary.ts`.
Da verificare con un DSGA: l'elenco dei profili ATA e dei tipi di rapporto.
