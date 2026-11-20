# apps/verifica (L2): lo strumento «Verifica»

Il compositore e correttore delle verifiche, un sito statico che funziona da solo e si collega al
registro (scheda TOOL-4, da fare). Aspetto e gesti del compositore `~/Sites/verifiche` (foglio
al centro, pannello, foglio leggibile per DSA) come riferimento visivo: il codice è nuovo.

Struttura, comandi e pubblicazione come il modello: `apps/orario/AGENTS.md` (porta di sviluppo
3010, permessi `TOOL_SCOPES.assessment`, ritorno `https://<sito>/collegato/`). Regole comuni:
`packages/tool-kit/AGENTS.md`.

## Regole

- Le regole delle prove vanno in un pacchetto puro (piano degli strumenti), mai qui.
- I nomi degli studenti arrivano dal registro solo per la correzione e restano nella pagina: mai
  nei file né nella copia del browser.
- I voti vanno al registro come proposte (`grade_proposals.write`): li conferma il docente.
