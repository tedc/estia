# REG-13 — Monte minimo PCTO per tipo di istituto

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `packages/domain/src/mandatory-hours.ts`, `docs/decisions.md`
- Esempio: `packages/domain/src/mandatory-hours.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/mandatory-hours.test.ts`, poi `pnpm check`
- Fatto quando: il monte minimo (licei, tecnici, professionali) è un parametro con default e fonte
  in `docs/decisions.md` («Da verificare» se incerta)
