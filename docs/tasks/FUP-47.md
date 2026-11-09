# FUP-47 — Decreti di assenza: numero di protocollo, rettifica, conteggi

- Priorità: P2
- Area: Personale (PERS-12)
- Livello: difficile
- Chi: —
- File: `apps/api/src/staff-requests/decree-pdf.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`, `apps/api/src/staff-requests/staff-requests.controller.ts`, `packages/domain/src/staff-absences.ts`
- Esempio: `apps/api/src/staff-records/certificate-pdf.ts` e l'annullamento dei certificati
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Il decreto stampa il proprio numero di protocollo. Un decreto sbagliato si rettifica con un nuovo atto che annulla il precedente con motivo, mai sovrascritto. Le assenze inserite senza domanda entrano nei conteggi. Il PDF non resta orfano nello storage se la transazione fallisce.

Aperto da PERS-12 (8/11).
