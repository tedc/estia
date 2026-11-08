# PROT-7 — Note per l'integrazione

Branch card/prot-7. Nessuna migrazione generata (vincolo del compito): va generata con
`pnpm --filter @registro/db db:generate` dallo schema Drizzle aggiornato e confrontata con lo SQL
qui sotto; poi la migrazione di grant a mano. Test con database da lanciare:
`packages/db/src/protocol-segnatura.test.ts`, `packages/db/src/protocol.test.ts` (caso nuovo
«keeps the codes of its segnatura…»), `apps/api/src/protocol/prot-7.e2e.test.ts`, e2e web
`apps/web/e2e/admin.e2e.ts` › «protocollo: il DS scrive i codici della segnatura…».

## SQL

Migrazione generata (`0192_protocol_segnatura.sql`, il numero è il prossimo libero):

```sql
ALTER TABLE "schools" ADD COLUMN "protocol_ipa_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "protocol_aoo_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "protocol_register_code" text;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD COLUMN "segnatura_ipa_code" text;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD COLUMN "segnatura_aoo_code" text;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD COLUMN "segnatura_register_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_protocol_codes_check" CHECK (("schools"."protocol_ipa_code" is null or "schools"."protocol_ipa_code" ~ '^[a-z0-9_]{2,40}$') and ("schools"."protocol_aoo_code" is null or "schools"."protocol_aoo_code" ~ '^[A-Z0-9_]{1,40}$') and ("schools"."protocol_register_code" is null or "schools"."protocol_register_code" ~ '^[A-Z0-9_]{1,40}$'));--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_segnatura_check" CHECK (("protocol_entries"."segnatura_ipa_code" is null and "protocol_entries"."segnatura_aoo_code" is null and "protocol_entries"."segnatura_register_code" is null) or ("protocol_entries"."segnatura_ipa_code" ~ '^[a-z0-9_]{2,40}$' and "protocol_entries"."segnatura_aoo_code" ~ '^[A-Z0-9_]{1,40}$' and "protocol_entries"."segnatura_register_code" ~ '^[A-Z0-9_]{1,40}$'));
```

Migrazione a mano (`0193_protocol_segnatura_grants.sql`):

```sql
-- The codes of the segnatura di protocollo (PROT-7): written by the principal and the DSGA
-- (POST /school/protocol-segnatura-settings), every change in audit_log.
GRANT UPDATE (protocol_ipa_code, protocol_aoo_code, protocol_register_code) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi niente `registro_enable_tenant_rls`. `protocol_entries` ha già
`GRANT SELECT, INSERT` sull'intera tabella (0079): le tre colonne nuove si scrivono solo alla
registrazione e **non** ricevono `GRANT UPDATE` (la registrazione non cambia mai, DPR 445/2000,
art. 53; il test db lo verifica con `permission denied`). `schools` ha già `SELECT` per
`registro_app`.

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08 — Segnatura di protocollo con i codici della scuola (PROT-7)

**Fonte.** DPR 445/2000, art. 55; Linee guida AgID sul documento informatico (2021), allegato 6;
IndicePA per i codici.

**Decisione.** Codice IPA, codice dell'AOO e codice del registro sono scelte della scuola:
colonne `schools.protocol_ipa_code`, `protocol_aoo_code`, `protocol_register_code` (gruppo
`PROTOCOL_SEGNATURA` di `criteria.ts`, `GET`/`POST /school/protocol-segnatura-settings`), vuote
all'inizio: il registro non propone codici, perché un codice inventato sarebbe una segnatura
falsa. Le scrivono il dirigente e il DSGA, responsabili del servizio di protocollo (come
`protocol.cancel`); le legge il personale. `checkSegnaturaCodes` (dominio) li controlla come
codici e li scrive come la segnatura (IPA in minuscolo, AOO e registro in maiuscolo).
Alla registrazione i codici in vigore si copiano sulla riga (`protocol_entries.segnatura_*`,
tutti o nessuno, senza `GRANT UPDATE`): correggere i codici non riscrive le segnature già date.
Le registrazioni di prima dei codici restano senza segnatura (`null`). La registrazione e
`GET /protocol/entries/:id` restituiscono `segnatura` (timbro) e `segnaturaXml`; gli elenchi solo
il timbro; `GET /protocol/entries/:id/segnatura.xml` scarica il file. Di una registrazione
riservata il timbro lo vede ogni lettore del protocollo, l'XML (oggetto e impronta) solo chi la
legge. L'XML resta in forma ridotta: va verificato contro lo XSD ufficiale prima di scambiare
documenti con un'altra AOO (decisione del 2026-10-21).
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — PROT-7: segnatura di protocollo con codice IPA, AOO e registro della scuola
  (`schools.protocol_*_code`, `POST /school/protocol-segnatura-settings`, dirigente e DSGA),
  copiati e fissati su ogni registrazione; `segnatura` e `segnaturaXml` nella registrazione e nel
  dettaglio, `GET protocol/entries/:id/segnatura.xml`; blocco nella pagina del Protocollo. Test:
  dominio +3, db +1 file e +1 caso, API e2e `prot-7.e2e.test.ts` (5 casi), web e2e +1. Migrazione
  da generare (6 colonne, 2 vincoli, 1 grant). Aperto: XSD ufficiale; registrazioni di prima dei codici
  senza segnatura.
```

## Per `docs/gaps.md`

Togliere PROT-7 dalle schede aperte (fatta).

## Da verificare

- **Registrazioni di prima dei codici.** Restano senza segnatura: non si attribuiscono a posteriori
  codici che la registrazione non aveva. Se la scuola o un esperto di protocollo informatico
  ritiene che vadano «timbrate» con i codici scritti dopo, serve una scelta (e una regola su
  quando), non una correzione silenziosa.
- **Schema XSD ufficiale** dell'allegato 6 (già aperto dalla decisione del 2026-10-21): l'XML è in
  forma ridotta, va verificato prima dell'interoperabilità tra AOO.
- **Chi scrive i codici**: oggi dirigente e DSGA (`writers` del gruppo). Se una scuola affida il
  servizio di protocollo a un altro responsabile, il gruppo va allargato con un ruolo, non con una
  costante.
- **Timbro testuale**: separatore « - » e ordine (IPA, AOO, registro, numero, data, verso) sono
  quelli di `protocolSegnatura` (PROT-2); le Linee guida non fissano la forma del timbro stampato.
  Se le scuole ne chiedono un'altra diventa un parametro della scuola.
