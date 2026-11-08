# FAM-1 — Consenso dello studente maggiorenne per area

- Priorità: P1
- Area: Famiglie, consensi e uscite
- Livello: difficile
- Chi: —
- File: `packages/domain/src/guardianship.ts`, `apps/api/src/families/families.service.ts`
- Esempio: la specifica `apps/api/src/families/fam-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/domain exec vitest run src/guardianship.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/families`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/families/fam-1.e2e.test.ts` (commento `// TASK FAM-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/families/families.e2e.test.ts` (`not_your_student`, accesso `communications_only`), `apps/api/src/worker/deliver.e2e.test.ts` (`recipient_no_longer_allowed`).
Regola di legge incerta: età e consenso per i dati scolastici (GDPR, art. 8) sono «Da verificare»: una voce in `docs/decisions.md`.

**Serve una migrazione (2026-10-21).** La scelta dello studente maggiorenne per area (voti, assenze, comunicazioni…) va salvata: serve una tabella (per esempio `adult_student_consents` con area e scelta) letta da `packages/domain/src/guardianship.ts` › `guardianMay`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: tabella `adult_student_consents` (vale l'ultima scelta), `GET`/`POST /students/:id/guardian-consent`, `guardianMay` con la scelta dello studente, scelta della scuola `adultStudentsChoose` (sì all'inizio), pagina `famiglia/[sid]/genitori`; la migrazione la scrive chi integra.
