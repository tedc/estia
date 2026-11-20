# SEC-20 — Uscire revoca le notifiche push del dispositivo

- Priorità: P2
- Area: Comunicazioni › Notifiche
- Livello: facile
- Chi: —
- File: l'uscita `apps/web/src/components/shell.tsx` (righe 102-106), le iscrizioni
  `apps/api/src/push/push-subscriptions.service.ts` (righe 103-125)
- Esempio: la revoca già fatta dal blocco del dispositivo `apps/web/src/app/(app)/notifiche/push-device-block.tsx`
  (righe 87-91)
- Controllo: e2e della webapp (dopo l'uscita l'iscrizione ha `revokedAt` e il worker non manda più) e
  dell'API (finita l'ultima iscrizione alla scuola, le iscrizioni push della persona sono revocate), poi
  `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B26). L'uscita
chiama solo la fine della sessione. Su un tablet di famiglia o un PC di laboratorio arrivano ancora le
notifiche dell'utente precedente («Una nota sul registro»), finché qualcun altro non si iscrive su quel
browser. Non portano nomi né contenuto.

Fatto quando:

1. Prima di uscire la webapp legge l'iscrizione del browser, chiama `POST /me/push-subscriptions/remove`
   con il suo endpoint e poi `unsubscribe()`. Se non c'è iscrizione, esce come prima.
2. Quando un account o l'ultima iscrizione a una scuola finisce, le sue iscrizioni push sono revocate.
