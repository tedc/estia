# COM-2 — Sciopero: servizi garantiti comunicati alle famiglie

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: media
- Chi: —
- File: `apps/api/src/communications/circulars.service.ts`
- Esempio: la specifica `apps/api/src/communications/com-2.e2e.test.ts` (test saltati, `// TASK COM-2`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/communications/com-2.e2e.test.ts` e fallo passare: `POST /communications/:id/strike-notice` (presidenza) con `date`: dalle adesioni `join` e dall'orario, una comunicazione alle famiglie delle classi toccate con classi e ore non garantite, mai chi sciopera né la materia; `not_a_strike` 422, una volta per data (`already_exists` 409). La regola dei servizi essenziali (L. 146/1990, accordo d'istituto) è una voce «Da verificare»

Test di permesso negato che devono restare verdi: `apps/api/src/communications/circulars.e2e.test.ts` (`signer_required`, `staff_admin_required`, `communication_not_found`).
