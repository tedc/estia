# FUP-72 — Strumenti esterni: errori del token e origini ammesse

- Priorità: P2
- Area: Strumenti esterni (PRV-2)
- Livello: media
- Chi: —
- File: `apps/api/src/client-access`, `apps/api/src/main.ts`, `apps/api/src/school-settings/criteria.ts` (`CLIENT_ACCESS`)
- Esempio: i controlli di `apps/api/src/client-access/prv-2.e2e.test.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: `/oauth/token` risponde con la forma d'errore di RFC 6749 § 5.2, senza rompere i codici d'errore già pubblicati per i chiamanti esistenti. Una voce sceglie l'elenco di origini ammesse per `/client/*` e `/oauth/token` (all'inizio: tutte, come oggi).

Aperto da PRV-2 (8/11).
