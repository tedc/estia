# Diario di sviluppo

Una voce per sessione, la più recente in alto: cosa è entrato, numeri, cosa resta aperto.
Breve: i dettagli stanno nei commit e nei documenti.

## 2026-10-19: modello dati completo del registro core

- 20 tabelle (`packages/db/drizzle/0002_core_model.sql`): struttura, persone, registro; 8 enum
  dal vocabolario di `packages/domain/src/vocabulary.ts`.
- RLS su tutte con una funzione unica, chiavi esterne composte con la scuola, atti immutabili
  con annullamento unico (permessi sulle colonne + trigger), giustificazioni accettate una volta.
- `domain`: validità dell'anno (¾ del monte ore, deroghe escluse).
- Test: il database di test si ricostruisce a ogni esecuzione; controlli generali che falliscono
  se una tabella nasce senza RLS (provato con una tabella vera senza RLS).
- Bug trovato dai test: una `CHECK` con `NULL` lasciava passare un ritardo senza minuti;
  corretto con `0004_fix_attendance_minutes_check.sql`.
- Numeri: 58 test (34 dominio, 22 db su Postgres vero, 2 api).
- Aperto: login (Better Auth) e ricerca dell'utente prima del contesto scuola; endpoint.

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
