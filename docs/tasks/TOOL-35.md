# TOOL-35 — «Verifica»: le segnalazioni dei docenti come issue di GitHub?

- Priorità: P2
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: umano
- Chi: — (serve una decisione dell'umano)
- File: le pagine `apps/verifica/src/app/aiuto/page.tsx` e `apps/verifica/src/app/privacy/page.tsx`, la regola
  degli strumenti statici in `docs/plans/2026-11-18-strumenti-separati.md`
- Esempio: `tools/verifiche/apps/web/src/lib/segnalazioni.ts` e
  `tools/verifiche/apps/web/src/components/Segnalazioni.tsx` (il vecchio apriva una issue con un server suo)
- Controllo: la decisione in `docs/decisions.md`; se si fa, test e e2e di `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Il vecchio strumento mandava le segnalazioni dei docenti come
issue di GitHub, con un server che teneva il token. «Verifica» è un sito statico senza server né account nostri
(TOOL-0): un token nel sito non si può mettere.

Dentro il registro (decisione 2026-11-21) il docente ha già un accesso nostro: la segnalazione può passare dal
registro, senza servizi esterni; la domanda resta aperta soprattutto per lo strumento da solo.

Da decidere: (a) un link che apre il modulo delle issue del repository già compilato (il docente serve un
account GitHub); (b) un'email della scuola o del progetto; (c) le segnalazioni passano dal registro quando lo
strumento è collegato; (d) niente, basta la pagina d'aiuto. In ogni caso nessun dato degli studenti nella
segnalazione, detto nella pagina della privacy.

Fatto quando: la scelta è in `docs/decisions.md` e, se serve, c'è una scheda per farla.
