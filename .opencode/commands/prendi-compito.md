---
description: Prende la prima scheda libera di docs/gaps.md e la porta a termine
---
Prendi un compito da `docs/gaps.md` e portalo a termine. $ARGUMENTS

1. Leggi `memory/current-task.md`: se c'è un compito in corso, continua quello.
2. Apri `docs/gaps.md` e scegli la **prima scheda libera** (`Chi: —`) della priorità più alta
   (P0, poi P1, poi P2). Se qui sopra è indicata una scheda o un'area, prendi quella. Salta le
   schede che dicono «serve l'umano».
3. Scrivi nella riga «Chi» il tuo nome e la data (`Chi: OpenCode, 2026-10-22`) e committa solo
   quella riga: `git commit -m "docs: take <id> in gaps"`.
4. Leggi i file della riga **File** e il modulo della riga **Esempio**; copia la forma
   dell'esempio. Se la scheda richiede una tabella nuova segui `/modulo-api` o `/nuova-tabella`.
   Tocca solo i file del compito.
5. Lancia i comandi della riga **Controllo** finché sono verdi (Postgres avviato con
   `docker compose up -d`), poi `pnpm check > /tmp/check.log 2>&1; echo $?` deve dare 0.
6. Verifica il criterio **Fatto quando**. Se non è vero, non è finito.
7. Chiudi: togli la scheda dalla sua priorità e aggiungi una riga alla tabella «Chiuse» in fondo
   con la data (tabella allineata con spazi); una riga in `docs/devlog.md`; una voce in
   `docs/decisions.md` se hai deciso qualcosa; aggiorna `memory/current-task.md`.
8. Committa con un comando a parte, mai concatenato al controllo con `;`:
   `git commit -m "feat(<area>): ..."` (o `fix`, `docs`, `test`). Mai push.

Se la scheda è troppo grande per una sessione, spezzala in due schede in `docs/gaps.md`, prendi
la prima e lascia l'altra libera.
