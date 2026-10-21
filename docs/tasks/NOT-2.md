# NOT-2 — Worker: consegna email (SMTP in UE)

- Priorità: P2
- Area: 
- Livello: difficile
- Chi: —
- File: la nuova app worker
- Esempio: l'interfaccia con driver in `apps/api/src/storage/storage.ts`
- Controllo: i test della nuova app, poi `pnpm check`
- Fatto quando: un test con un server SMTP finto prova l'invio e i tentativi fino a `failed`
