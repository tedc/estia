# SUB-1 — Avviso al supplente, con presa visione

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: difficile (notifiche, migrazione)
- Chi: —
- File: `assign` in `apps/api/src/cover/cover.service.ts`; il modulo `apps/api/src/notifications/`; la giornata del docente `apps/web/src/app/(app)/oggi/page.tsx`
- Esempio: la presa visione delle comunicazioni (`apps/api/src/communications/`) e le notifiche email
- Controllo: i test di `cover` e `notifications`, poi `pnpm check`
- Fatto quando: appena la presidenza sceglie il supplente, il docente riceve una notifica (email
  subito, push quando c'è NOT-3) con giorno, ora, classe, aula e plesso, mai il motivo dell'assenza;
  nella sua giornata la supplenza compare in cima con «Presa visione»; il cruscotto mostra chi l'ha
  vista e chi no, così la mattina si sa chi chiamare al telefono

Idea presa da `teachers-table` (strumento della referente del Buontalenti), che oggi copia un testo
per WhatsApp: qui il messaggio parte da solo e la conferma resta registrata.
