# LEZ-39 — «Lezioni»: le regole della scuola e la schermata dei parametri

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: un gruppo nuovo in `apps/api/src/school-settings/criteria.ts`; la schermata dei parametri della web; `resolveRules` di LEZ-3
- Esempio: gli altri gruppi di `apps/api/src/school-settings/criteria.ts`
- Controllo: e2e (la scuola cambia un limite; il docente non lo rende più severo), `pnpm check`

Lo strato della scuola delle regole (LEZ-3, LEZ-23): AGENTS.md §7.

Fatto quando:

1. Un gruppo dei criteri con valori iniziali presi dal preset: misure, limiti, mosse, sezioni ammesse, materie per «Altre materie».
2. Una schermata per cambiarli, con la spiegazione che sono consigli.
3. Lo strumento li legge dal registro e li passa a `resolveRules`.
