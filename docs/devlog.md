# Diario di sviluppo

Una voce per sessione, la più recente in alto: cosa è entrato, numeri, cosa resta aperto.
Breve: i dettagli stanno nei commit e nei documenti.

## 2026-10-17: fondamenta

- Monorepo pnpm + Turborepo: `domain`, `contracts`, `db`, `api` (NestJS 12/Fastify), `web` (Next 16 PWA).
- `domain`: id con prefisso (Crockford base32), lettura dei voti italiani («6+», «6½», «5/6») con
  valore di «+»/«-» configurabile per scuola, media ponderata.
- `db`: Drizzle, migrazioni SQL, due ruoli, RLS su `schools` e `audit_log` (solo in aggiunta),
  `withTenant()`, `assertTestDatabase()`.
- `api`: `/health` con controllo del database, OpenAPI 3.0 su `/docs`, configurazione validata.
- `web`: pagina di stato che legge l'API con lo schema condiviso, manifest PWA.
- Controlli: `pnpm layers` (dimostrato su violazioni vere), `pnpm docs:check`.
- Numeri: 40 test (26 dominio, 12 db di cui 4 RLS su Postgres vero, 2 api), build e lint verdi.
- Aperto: vedi `docs/gaps.md` › P0 (modello dati, remoto + CI, contatti, nome).
