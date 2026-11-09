# FUP-34 — Firme collegiali: chi vede «Firma come presidente», presenze, segretario

- Priorità: P2
- Area: Organi (HYB-7)
- Livello: media
- Chi: —
- File: `apps/web/src/components/collegial-signatures.tsx`, `apps/api/src/collegial-signatures/collegial-signatures.service.ts`, `apps/api/src/bodies/bodies.service.ts`, `apps/api/src/school-settings/criteria.ts` (`COLLEGIAL_SIGNATURES`)
- Esempio: `requireMeetingChairSigner` nel servizio delle firme
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Il pannello mostra «Firma come presidente» solo a chi l'API lascia firmare (oggi la segreteria riceve il 403 `chair_signer_required`). `POST body-meetings/:id/attendance` dopo l'approvazione del verbale risponde con un codice stabile e chiaro, non `rule_violated`. Una voce sceglie se ci si può segnare presenti solo il giorno della seduta (oggi fisso) e chi firma come segretario quando l'organo non ne ha uno.

Aperto da HYB-7 (9/11).
