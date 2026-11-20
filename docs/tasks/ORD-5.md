# ORD-5 — Togliere dalle schermate ciò che vale solo per le superiori

- Priorità: P1
- Area: Interfaccia › Ordini di scuola
- Livello: media
- Chi: —
- File: PCTO in `apps/web/src/app/(app)/classi/[id]/layout.tsx`, `apps/web/src/app/(app)/classi/[id]/ore/page.tsx`,
  `apps/web/src/app/(app)/studenti/[id]/page.tsx`, `apps/web/src/lib/format.ts`; credito in
  `apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`, `apps/web/src/components/report-card.tsx`,
  `apps/web/src/components/scrutiny-outcomes.tsx`; documento del 15 maggio in
  `apps/web/src/app/(app)/documenti/page.tsx`; «biennio» in `apps/web/src/app/(app)/competenze/page.tsx`
- Esempio: il percorso PCTO del corso, `pctoTrack` di `courses` in `packages/db/src/schema/structure.ts`
  (oggi la scheda «Ore e PCTO» di `apps/web/src/app/(app)/classi/[id]/layout.tsx` si vede sempre)
- Controllo: test dei componenti e e2e della webapp con una classe di primaria e una di superiori, con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Oggi una maestra di primaria vedrebbe PCTO, credito,
documento del 15 maggio e «biennio». Dopo ORD-3.

Fatto quando:

1. **PCTO** e tutor di stage si vedono solo per le classi con un corso che ha il percorso PCTO.
2. **Credito** e sue colonne si vedono solo se le regole dell'ordine lo prevedono.
3. **Documento del 15 maggio** solo per l'ultimo anno delle superiori; le parole «quinta» e «biennio»
   vengono dalle regole dell'ordine, non dal testo fisso.
4. **Le parole per ordine**: «alunno» o «bambino» o «studente», «sezione» o «classe», «docenti di
   sezione» o «consiglio di classe». Un piccolo dizionario per ordine in `apps/web/src/lib/format.ts`,
   usato dalle schermate.
5. Le API non cambiano: nascondere non vuol dire cancellare dati né valori enumerati.
