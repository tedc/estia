# SEC-7 — Gli atti dei docenti e del consiglio non sono della segreteria

- Priorità: P1
- Area: Sicurezza › Autorizzazione
- Livello: difficile
- Chi: —
- File: i controlli `apps/api/src/common/access.ts` (`requireCouncilChair` righe 183-193,
  `requireClassRegisterAccess` righe 197-205), il registro `apps/api/src/register/register.service.ts`
  (`recordGrade`, `cancelGrade`, `cancelAttendanceEvent`, `countsAsDerogation`, `cancelNote`), gli scrutini
  `apps/api/src/scrutiny/scrutiny.service.ts` e `apps/api/src/scrutiny/outcomes.service.ts`, le capacità
  `packages/domain/src/permissions.ts` (`REGISTER_ADMIN`)
- Esempio: la firma del presidente che già esclude la segreteria (`chair_signer_required` in
  `apps/api/src/collegial-signatures/collegial-signatures.service.ts`), gli atti su carta in
  `apps/api/src/common/paper-records.ts`
- Controllo: e2e dell'API (segreteria, DSGA e ufficio alunni ricevono 403 su `POST /grades`, `POST /notes`,
  `/grades/:id/cancel`, apertura, chiusura ed esiti dello scrutinio, deroghe; la presidenza passa; la
  lettura resta), accanto a `apps/api/src/register/register.e2e.test.ts`, poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M6). `isAdmin`
passa prima di ogni controllo sulla materia, e `isAdmin` comprende segreteria, DSGA e ufficio alunni.
Così la segreteria mette voti a proprio nome e note disciplinari in ogni classe, annulla voti, note e
assenze di altri, apre e chiude scrutini, fissa esiti e concede deroghe (DPR 122/2009 art. 14 c. 7).
Riprodotto nel database di sviluppo. I messaggi di errore dicono «solo chi l'ha dato o la presidenza»,
ma il codice fa altro. Tutto resta registrato e annullabile, quindi è una questione di competenza.

Fatto quando:

1. Una capacità solo della presidenza (per esempio `register.override`) sostituisce `isAdmin` in
   `cancelGrade`, `cancelNote`, `cancelAttendanceEvent`, `countsAsDerogation` e `requireCouncilChair`
   (presidenza o coordinatore).
2. In `requireClassRegisterAccess` `register.admin` vale per leggere; scrivere voti, note e prove
   chiede una cattedra, una supplenza o la capacità della presidenza.
3. Se la segreteria deve trascrivere atti su carta, lo fa con `paperRecordColumns()` indicando chi ha
   firmato davvero.
4. Chi può annullare gli atti degli altri, oltre alla presidenza, è un parametro della scuola, con
   valore iniziale «solo la presidenza».
5. I messaggi di errore dicono quello che il codice fa.
