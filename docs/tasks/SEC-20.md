# SEC-20 — Uscire revoca le notifiche push del dispositivo

- Priorità: P2
- Area: Comunicazioni › Notifiche
- Livello: facile
- Chi: gruppo «mad» (20/11), fatta; resta l'e2e della webapp (sotto)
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

Stato (20/11, gruppo «mad»):

1. Fatto: `forgetPushOnThisDevice` (`apps/web/src/lib/push-device.ts`), chiamata da `signOut` in
   `apps/web/src/components/shell.tsx`: prima `POST /me/push-subscriptions/remove`, poi
   `unsubscribe()`; senza iscrizione, con un errore o dopo 3 secondi esce come prima. Revisione
   (20/11): il browser si disiscrive anche quando il registro non risponde (prima un PC di
   laboratorio offline restava iscritto); ogni passo ha il suo tempo massimo. Test unitario
   `apps/web/src/lib/push-device.test.ts`.
2. Fatto nel worker: `tenantPushStore().live` controlla che la persona abbia un'iscrizione in
   vigore nella scuola (le date di `SchoolContextGuard`); se non ce l'ha revoca i suoi browser con
   `revoked_reason = 'access_ended'` (migrazione 0299) e non manda nulla. Copre anche le
   iscrizioni che finiscono da sole per data, senza un evento. Il registro non ha ancora la
   chiusura di un account (né ban né cancellazione in Better Auth): quando arriverà, finisce con
   le iscrizioni e la stessa regola la copre. Test: `apps/api/src/push/push.e2e.test.ts`.

Aperto: l'e2e Playwright dell'uscita (Chromium senza servizio push vero: va simulato
`pushManager.getSubscription` con `addInitScript` e controllata la richiesta a
`/me/push-subscriptions/remove`). Non fatto in questo gruppo: gli e2e della webapp girano sul
database di sviluppo e sulle porte degli altri agenti.
