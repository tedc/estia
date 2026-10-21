# PLAN-7 — Tempi di conservazione dei piani e dei loro allegati

- Priorità: P1
- Area: Piani
- Livello: umano
- Chi: — (serve l'umano con il DPO della scuola pilota)
- File: `docs/compliance/gdpr.md`
- Esempio: le altre voci di conservazione in `docs/compliance/gdpr.md`
- Controllo: `pnpm check`
- Fatto quando: i tempi di conservazione di PEI, PDP, PFI, verbali del GLO e loro allegati,
  concordati con il DPO, sono scritti in `docs/compliance/gdpr.md`; se servono, una scheda
  `difficile` per la loro applicazione automatica

Gli allegati dei piani hanno già l'accesso ristretto del piano (test in
`apps/api/src/student-plans/special-data.e2e.test.ts`, PLAN-2). Manca la decisione su quanto
tenerli: dati dell'art. 9 GDPR, con obblighi di conservazione degli atti della scuola.
