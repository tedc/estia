# API pubblica

Un'unica API per tutti: la nostra webapp, l'app, le integrazioni, gli agenti AI e chi sviluppa
su di noi. Regole di forma, errori e versioni: `docs/rules/api-conventions.md`.

## Oggi

| Metodo | Percorso    | Cosa fa                                   |
|--------|-------------|-------------------------------------------|
| GET    | `/health`   | stato dell'API e del database             |
| GET    | `/docs`     | documentazione interattiva (Swagger UI)   |
| GET    | `/docs-json`| documento OpenAPI 3.0                     |

## Previsto

- Autenticazione per persone (sessione) e per applicazioni di terzi (token con ambiti limitati,
  revocabili, legati a una scuola).
- Un client TypeScript generato dall'OpenAPI e pubblicato su npm.
- Webhook per gli eventi (voto inserito, assenza da giustificare), firmati.
