# SEC-10 — Ogni lettura di dati particolari in `audit_log`

- Priorità: P1
- Area: Privacy › Dati particolari
- Livello: media
- Chi: —
- File: i bisogni dei piani `apps/api/src/student-plans/plan-cycle.service.ts` (riga 428), i provvedimenti
  `apps/api/src/discipline/discipline.service.ts` (riga 139), gli esoneri
  `apps/api/src/presence/arrangements.service.ts` (riga 162), gli allegati
  `apps/api/src/attachments/attachments.service.ts` (riga 111), le azioni `apps/api/src/common/actions.ts`
- Esempio: le note sanitarie, le cui letture e rifiuti sono già registrati (REG-16), e il test
  `apps/api/src/student-plans/special-data.e2e.test.ts`
- Controllo: e2e accanto a `special-data.e2e.test.ts` (ogni lettura e ogni rifiuto lascia una riga senza
  contenuto) e un controllo del repository che segnala `specialRelation()` dentro `actions.read`, poi
  `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M9). Le letture dei
bisogni dei piani (la base L.104 o DSA, cioè dati sanitari), dei provvedimenti disciplinari, degli
esoneri (anche di religione) e dell'elenco degli allegati dei piani non lasciano traccia.
`docs/rules/privacy-ai.md` chiede «audit di ogni lettura» per PEI, PDP e certificazioni. L'accesso è già
ristretto a chi ha una relazione con lo studente: manca la rendicontazione.

Fatto quando:

1. Queste letture passano da una lettura registrata, con righe senza contenuto (`plan_need.read`,
   `disciplinary_measure.read`, `exemption.read`, `attachment.list` per i piani e i provvedimenti),
   con `studentId` nei dettagli.
2. I rifiuti sono registrati come per le note sanitarie (`recordingRefusal`).
3. Un controllo in `scripts/` fa fallire `pnpm check` se `specialRelation()` sta dentro `actions.read`.
