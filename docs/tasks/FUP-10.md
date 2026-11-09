# FUP-10 — E2e web del comodato dei libri e dei codici di attivazione

- Priorità: P1
- Area: Libri (TXT-2, TXT-3)
- Livello: facile
- Chi: —
- File: `apps/web/e2e/admin.e2e.ts`, `apps/web/e2e/family.e2e.ts`, `apps/web/src/app/(app)/libri/comodato`, `apps/web/src/app/(app)/famiglia/[sid]/comodato`, `apps/web/src/app/(app)/famiglia/[sid]/libri`, `apps/web/src/components/shell.tsx`
- Esempio: `libri di testo: la presidenza sceglie cosa pubblicare` in `apps/web/e2e/admin.e2e.ts`
- Controllo: le nuove prove Playwright verdi in dev (giorno feriale), poi `pnpm check`
- Fatto quando: Prove Playwright con `expectAccessible` per `/libri/comodato` (copie, domanda, graduatoria, consegna, restituzione), per `/famiglia/[sid]/comodato` (la domanda della famiglia) e per «la famiglia salva un codice» in `/famiglia/[sid]/libri`. La voce di menu «Libri in comodato» in `shell.tsx` compare solo a chi l'API lascia passare (oggi la vedono anche i docenti, che ricevono un rifiuto).

Aperto da TXT-2 e TXT-3 (8/11).
