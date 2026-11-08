# NOT-3 — Worker: push (Web Push con VAPID)

- Priorità: P2
- Area: 
- Livello: facile
- Chi: —
- File: la nuova app worker, `apps/web/src/app/manifest.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts` (driver finto per i test)
- Controllo: i test della nuova app, poi `pnpm check`
- Fatto quando: un test prova l'invio push con un driver finto e la sottoscrizione si salva dall'API

Fatto il 8/11: Web Push senza dipendenze nel worker di `apps/api` (cifratura RFC 8291 provata con l'esempio dell'RFC, VAPID RFC 8292), driver finto `FakeWebPushSender`; browser in `push_subscriptions` (`GET/POST /me/push-subscriptions`, `/remove`), solo verso i servizi push noti; il testo lo sceglie la scuola (`GET/POST school/push-settings`, default il tipo di novità); `apps/web/public/sw.js` e il blocco «Notifiche push su questo dispositivo». Migrazione da generare (INTEGRATION-NOTES.md).
