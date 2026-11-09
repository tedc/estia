# FUP-39 — Supplenze: firme, notifica e presenze degli studenti

- Priorità: P2
- Area: Supplenze (SUB-6, SUB-7, SUB-8)
- Livello: media
- Chi: —
- File: `apps/api/src/substitutions/substitutions.service.ts`, `apps/api/src/register/register.service.ts`, `apps/api/src/school-settings/criteria.ts` (`SUBSTITUTION_SIGNATURES`), `apps/web/src/app/(app)/famiglia/[sid]/assenze/page.tsx`
- Esempio: `checkRegisterSignature` di HYB-7 e la scelta `anticipationSignature` di SUB-8
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: La notifica `substitution` dice dove firmare, in base alla scelta della scuola (registro, foglio o entrambi). Tre voci di `SUBSTITUTION_SIGNATURES`: se con «solo sul foglio» il registro rifiuta anche la firma della lezione (all'inizio no); se chi anticipa può firmare la materia dell'assente in modo `own_subject` (all'inizio no); se le presenze del giorno mostrano l'entrata o uscita della classe per il singolo studente (all'inizio no).

Aperto da SUB-6, SUB-7, SUB-8 (8/11).
