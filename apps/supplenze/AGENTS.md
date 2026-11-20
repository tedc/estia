# apps/supplenze (L2): lo strumento «Supplenze»

Il cruscotto delle supplenze del giorno, un sito statico che funziona da solo e si collega al
registro (scheda TOOL-2, da fare; il foglio per i collaboratori scolastici è SUB-9). Aspetto e
gesti presi da `teachers-table` come riferimento visivo: non si copia codice, **mai dati**.

Struttura, comandi e pubblicazione come il modello: `apps/orario/AGENTS.md` (porta di sviluppo
3011, permessi `TOOL_SCOPES.substitutions`, ritorno `https://<sito>/collegato/`). Regole comuni:
`packages/tool-kit/AGENTS.md`.

## Regole

- Le regole delle supplenze stanno in `packages/domain` (il motore `SUB-*` del registro), mai
  qui; criteri e priorità sono della scuola.
- Mai i motivi delle assenze; ogni sostituzione è una proposta che una persona conferma nel
  registro.
- Il foglio del giorno si stampa per chi lavora su carta.
