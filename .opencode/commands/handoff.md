---
description: Fine sessione - aggiorna stato vivo, diario e mancanze
---
Chiudi la sessione in modo che il prossimo agente riprenda senza chiedere nulla.

1. Esegui `pnpm check`. Se non è verde, scrivilo chiaramente nello stato (non nasconderlo).
2. Sovrascrivi `memory/current-task.md`: dove siamo, prossima azione concreta, cosa si aspetta
   dall'umano. Solo lo stato attuale, aggiorna la data.
3. Aggiungi in cima a `docs/devlog.md` una voce datata: cosa è entrato, numeri, cosa resta aperto.
4. Aggiorna `docs/gaps.md` (voci chiuse in fondo con la data, voci nuove nella priorità giusta)
   e `docs/decisions.md` se hai preso decisioni.
5. Mostra `git status` e proponi un commit convenzionale. Non fare commit né push senza conferma.

$ARGUMENTS
