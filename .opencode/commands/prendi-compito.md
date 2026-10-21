---
description: Prende la prima scheda libera del tuo livello da docs/gaps.md e la porta a termine
---
Prendi un compito e portalo a termine. $ARGUMENTS

1. Leggi `memory/current-task.md`: se c'è un compito in corso, continua quello.
2. Apri `docs/gaps.md` (solo l'indice, è corto). Scegli la **prima scheda libera** (`Chi: —`) in
   ordine P0, P1, P2, **del tuo livello**: se sei un modello gratuito o piccolo prendi solo
   `facile` (o `media` se l'umano lo dice qui sopra); `difficile` solo un modello forte; salta
   sempre `umano`. Se qui sopra è indicata una scheda (`SCR-W8`) o un'area, prendi quella.
3. Scrivi il tuo nome e la data nella colonna «Chi» dell'indice e nella riga «Chi» della scheda
   (`OpenCode, 2026-10-22`); committa solo questo: `git commit -m "docs: take <id>"`.
4. Leggi **solo** `docs/tasks/<ID>.md`, i file della riga File e l'Esempio (più il Mockup, se c'è).
   Copia la forma dell'esempio. Schermate: `/nuova-schermata`; tabelle: `/modulo-api` o
   `/nuova-tabella`. Tocca solo i file del compito.
5. Lancia i comandi della riga Controllo finché sono verdi (Postgres con `docker compose up -d`),
   poi `pnpm check > /tmp/check.log 2>&1; echo $?` deve dare 0. Leggi il log solo se non è 0, e
   solo le righe con `error`, `×` o `FAIL`.
6. Verifica «Fatto quando». Se non è vero, non è finito.
7. Livello `media`: prima del commit chiedi all'umano di lanciare `/rivedi` con un modello forte.
8. Chiudi: cancella `docs/tasks/<ID>.md`, sposta la riga dell'indice nella tabella «Chiuse» con la
   data, una riga in `docs/devlog.md`, una voce in `docs/decisions.md` se hai deciso qualcosa,
   aggiorna `memory/current-task.md`.
9. Committa con un comando a parte, mai concatenato al controllo con `;`:
   `git commit -m "feat(<area>): ..."` (o `fix`, `docs`, `test`). Mai push.

Se la scheda è troppo grande, spezzala in due file in `docs/tasks/` (e due righe nell'indice),
prendi la prima e lascia l'altra libera.
