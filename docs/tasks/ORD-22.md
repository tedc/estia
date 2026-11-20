# ORD-22 — Infanzia: obbligo vaccinale come requisito d'accesso

- Priorità: P2
- Area: Segreteria › Iscrizioni
- Livello: difficile
- Chi: —
- File: gli studenti in `packages/db/src/schema/people.ts`, la salute in `packages/db/src/schema/health.ts`,
  la privacy in `docs/rules/privacy-ai.md` e `docs/compliance/`
- Esempio: le note sanitarie `student_health_notes` in `packages/db/src/schema/health.ts`
- Controllo: test RLS, e2e dell'API (solo la segreteria vede lo stato), poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Per l'infanzia la regolarità vaccinale è requisito
d'accesso (L. 119/2017). Il registro tiene il minimo: mai dati sanitari.

Fatto quando:

1. Per ogni iscritto all'infanzia la segreteria segna **solo lo stato**: in regola, non in regola, in
   attesa, con data e fonte (elenco dell'ASL o documento della famiglia); nessun vaccino, nessuna
   diagnosi.
2. Lo vedono **solo la segreteria e il dirigente**; ogni lettura e modifica in `audit_log`. Uno stato
   nuovo non sovrascrive il precedente: si aggiunge, e uno sbagliato si annulla con motivo.
3. La scuola sceglie se ricevere l'elenco dall'ASL o il documento dalla famiglia (forme ibride).
4. Le scadenze e il trattamento degli iscritti non in regola si verificano con la norma e con una scuola
   dell'infanzia prima di scrivere il codice (ORD-30).
