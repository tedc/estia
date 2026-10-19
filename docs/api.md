# API pubblica

Un'unica API per tutti: la nostra webapp, l'app, le integrazioni, gli agenti AI e chi sviluppa
su di noi. Regole di forma, errori e versioni: `docs/rules/api-conventions.md`.

## Oggi

| Metodo | Percorso    | Cosa fa                                   |
|--------|-------------|-------------------------------------------|
| GET    | `/health`   | stato dell'API e del database             |
| POST   | `/api/auth/sign-in/email` | accesso con password (Better Auth) |
| GET    | `/api/auth/sign-in/social`, `/api/auth/callback/{spid,cie}` | accesso SPID e CIE |
| GET    | `/me`       | utente, metodo di accesso, scuole e ruoli |
| GET    | `/me/school`| contesto nella scuola di `X-School-Id`    |
| GET    | `/docs`     | documentazione interattiva (Swagger UI)   |
| GET    | `/docs-json`| documento OpenAPI 3.0                     |

## Previsto

- Autenticazione per applicazioni di terzi (token con ambiti limitati, revocabili, legati a una
  scuola). Quella per le persone c'è già: `docs/auth.md`.
- Un client TypeScript generato dall'OpenAPI e pubblicato su npm.
- Webhook per gli eventi (voto inserito, assenza da giustificare), firmati.
