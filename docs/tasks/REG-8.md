# REG-8 — Provvedimenti: Statuto vigente dopo la L. 150/2024

- Priorità: P1
- Area: Registro di classe
- Livello: umano
- Chi: — (serve un esperto: il testo vigente dello Statuto)
- File: `packages/domain/src/discipline.ts`, `docs/decisions.md`
- Esempio: `packages/domain/src/discipline.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/discipline.test.ts`, poi `pnpm check`
- Fatto quando: tipi e limiti confrontati con il testo vigente, con la fonte citata in
  `docs/decisions.md` (togli «Da verificare» solo se confermato da un esperto)
