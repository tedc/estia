# TOOL-7 — «Verifica» dentro il registro: voti scritti o proposte?

- Priorità: P1
- Area: Strumenti separati › Verifica
- Livello: umano
- Chi: — (serve una decisione dell'umano, poi una scheda difficile)
- File: `apps/verifica/src/register-gateway.ts` (`sendOneByOne`), `apps/verifica/AGENTS.md`, la tabella
  `grade_proposals` in `packages/db/src/schema/client-access.ts` (`grant_id` obbligatorio)
- Esempio: le proposte da fuori (PRV-2), che diventano voti quando il docente le conferma in `/strumenti`
- Controllo: e2e di `apps/verifica` in modalità sessione, poi `pnpm check`

Resta da TOOL-4 (chiusa il 20/11/2026). Da dentro il registro (con `NEXT_PUBLIC_REGISTER_SESSION_API_URL`,
TOOL-3) «Verifica» scrive i voti con `POST /grades` dopo un dialogo di conferma, uno alla volta: è il docente
che li scrive con il suo accesso. Da fuori manda proposte. Le proposte con la sessione non si possono fare
senza una migrazione (`grade_proposals.grant_id` è obbligatorio).

Da decidere: tenere la scrittura diretta (com'è oggi, scritto in `docs/decisions.md`, voce TOOL-4) oppure
proposte anche da dentro (migrazione: `grant_id` facoltativo con un vincolo «grant o sessione»). Fatto quando
la scelta è in `docs/decisions.md` e, se cambia, lo strumento e i test la seguono.
