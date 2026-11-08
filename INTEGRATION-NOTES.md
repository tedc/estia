# Note di integrazione: PERS-2 (allegati alla domanda del personale)

Ramo card/pers-2. Nessun file in `packages/db/drizzle/`: la migrazione la genera l'integratore.

## Migrazione

Solo additiva: un valore nuovo in fondo all'enum (stesso schema di `0110_albo_originals.sql`).
Nessuna tabella nuova, nessuna colonna, nessuna policy RLS o grant nuovi: gli allegati restano in
`attachments` (già con `school_id`, RLS e grant), e lo schema Drizzle cambia solo perché
`attachmentOwnerKindEnum` legge `ATTACHMENT_OWNER_KINDS` di `packages/domain/src/vocabulary.ts`.

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'staff_request';
```

`drizzle-kit generate` dovrebbe produrre esattamente questa riga (più lo snapshot). `ADD VALUE` non
può essere usato nella stessa transazione in cui il valore viene usato: va da solo nel suo file.

## Voce per `docs/decisions.md`

```md
### 2026-11-08: gli allegati della domanda del personale sono riservati come la domanda (PERS-2)

Una domanda dello sportello del personale prende allegati (un'autocertificazione, un certificato:
il numero del certificato telematico non sempre basta) con il tipo `staff_request`, aggiunto in
fondo a `ATTACHMENT_OWNER_KINDS`. Il permesso sul file è il permesso sulla domanda, che è
protocollata come riservata: allega (e ritira) solo il richiedente, e solo finché la domanda
attende la decisione (`already_decided`, `staff_request_withdrawn` dopo); leggono il richiedente e
chi la decide, cioè il ruolo fissato sulla domanda alla presentazione secondo la scelta della
scuola (CONF-1: dirigente, vicario su delega o DSGA). Non legge la segreteria, né gli altri
docenti. Chi decide non ritira il file del richiedente: la domanda e i suoi documenti sono suoi.
Nessun parametro nuovo: chi vede gli allegati discende dalla scelta di chi decide, che è già della
scuola. La regola «chi può decidere» è uscita in `apps/api/src/staff-requests/decider.ts`, usata
sia dalla decisione sia dagli allegati.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 PERS-2: allegati alla domanda del personale (`staff_request`): allega il richiedente
  finché la domanda attende, leggono lui e chi la decide (CONF-1); pulsante «Allegati» in
  `/personale` e `/segreteria/personale`. Specifica `pers-2.e2e.test.ts` senza skip (4 casi, due
  aggiunti: dopo la decisione e dopo il ritiro). Migrazione: `ALTER TYPE attachment_owner_kind ADD
  VALUE 'staff_request'`. Test con database da far girare in sviluppo.
```

## `docs/gaps.md`

Segnare PERS-2 come fatta (la scheda dice già «Fatto il 8/11»).

## Specifica cambiata, e perché

- `describe.skip` → `describe.skipIf(!HAS_TEST_DATABASE)`, come gli altri e2e: senza database il
  test non può girare e `pnpm test` deve restare verde.
- Due casi aggiunti: il richiedente non allega più dopo la decisione (`422 already_decided`) e chi
  decide non ritira il file (`403`); non si allega a una domanda ritirata
  (`422 staff_request_withdrawn`).

## Da far girare (con il database di test)

```sh
pnpm --filter @registro/api exec vitest run src/attachments src/staff-requests
```

Restano da verificare in verde con il database: `attachments.e2e.test.ts`
(`attachment_access_denied`), `staff-requests.e2e.test.ts` (`role_required`,
`not_your_decision`, `own_request`) e il nuovo `pers-2.e2e.test.ts`.

## Da verificare

- **Documentazione al rientro.** Il CCNL Scuola consente di documentare alcuni permessi (motivi
  personali o familiari, anche con autocertificazione) dopo la fruizione. Oggi il richiedente
  allega solo finché la domanda attende; un documento che arriva dopo la decisione passa dal
  protocollo in entrata o dal fascicolo. Se le scuole chiedono di allegare anche dopo
  l'approvazione, va un parametro della scuola (per esempio in `STAFF_LEAVE`, default «solo
  prima della decisione») e una scheda nuova.
- **Ufficio del personale.** Per scelta della specifica la segreteria non legge gli allegati, come
  la registrazione riservata. Se una scuola vuole che l'ufficio del personale li veda per il
  fascicolo, è un parametro da aggiungere (default: no), da valutare con il DPO.
- Nessun e2e web (Playwright) per il pulsante «Allegati»: va aggiunto con il database di sviluppo.
