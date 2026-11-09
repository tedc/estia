# STAT-1 — Valutazione d'impatto del rischio di dispersione

- Priorità: P2
- Area: 
- Livello: media
- Chi: —
- File: `docs/compliance/gdpr.md`
- Esempio: `docs/compliance/gdpr.md`
- Controllo: `pnpm docs:check`, poi `pnpm check`
- Fatto quando: la valutazione d'impatto (GDPR, art. 35) è scritta prima dell'uso su larga scala

Fatto il 8/11: valutazione d'impatto in `docs/compliance/dpia-rischio-dispersione.md` (da firmare dalla scuola con il DPO); la scuola sceglie chi vede i segnali (`schools.risk_dropout_audience`, `dropoutAudience` in `/school/risk-settings`, default `class_teachers`, `off` = non si calcolano) da «Parametri della scuola»; test di dominio ed e2e (`stat-1.e2e.test.ts`).
