# NOT-3 — Worker: push (Web Push con VAPID)

- Priorità: P2
- Area: 
- Livello: facile
- Chi: —
- File: la nuova app worker, `apps/web/src/app/manifest.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts` (driver finto per i test)
- Controllo: i test della nuova app, poi `pnpm check`
- Fatto quando: un test prova l'invio push con un driver finto e la sottoscrizione si salva dall'API
