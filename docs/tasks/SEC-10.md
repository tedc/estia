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

Fatto il 20/11: `actions.recordedRead()` (`apps/api/src/common/actions.ts`) è la lettura
registrata, con i rifiuti (`recordingRefusal`). Passano da lì i bisogni dei piani
(`plan_need.read`), i provvedimenti (`disciplinary_measure.read`), i ricorsi
(`disciplinary_appeal.read`), le prese visione e le consegne dei provvedimenti
(`discipline_acknowledgement.read`), gli esoneri (`exemption.read`), i tutor del PFI
(`pfi_tutor.list`), l'elenco degli allegati di piani, consegne e ricorsi (`attachment.list`), con i
rifiuti `…_refused`; anche lo scaricamento di un allegato rifiutato lascia
`attachment.download_refused`. Ogni riga ha `details.studentId` e mai il contenuto (base, testo,
tipo di esonero); `health_note.read` e `student_plan.list` hanno ora anche `studentId`. Controllo
`scripts/check-special-reads.mjs` (`pnpm special-reads:check`, dentro `pnpm check`, con i suoi
test); e2e `apps/api/src/student-plans/special-reads.e2e.test.ts`.

Revisione del 20/11: anche le misure in vigore dei piani (`GET /students/:id/plan-measures`,
`student_plan.measures_read`) registrano il rifiuto (`student_plan.measures_read_refused`) e
`studentId`; il controllo segnala anche le funzioni dello stesso file che arrivano a
`specialRelation()` (`private relation(…)`, e i loro involucri) e `actions\n.read(`. Non vede un
involucro importato da un altro file (`requireOwnerAccess` degli allegati, coperto a mano con
`SPECIAL_OWNER_KINDS`).
