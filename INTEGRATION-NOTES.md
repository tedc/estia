# STAT-1: note per l'integrazione

Ramo card/stat-1. Valutazione d'impatto del rischio di dispersione
(`docs/compliance/dpia-rischio-dispersione.md`) e, come misura che la valutazione richiede, la
scelta della scuola su **chi vede i segnali** (`schools.risk_dropout_audience`, campo
`dropoutAudience` del gruppo `RISK` in `/school/risk-settings`).

## Migrazione (serve)

Nessuna tabella nuova: `schools` ha già la sua RLS, serve solo la colonna con il vincolo e il
permesso di scrittura per `registro_app`. Due file, come 0145-0146, con i numeri liberi al momento
dell'integrazione (oggi l'ultima è 0193). Generare la prima con `pnpm db:generate` dallo schema
Drizzle (deve uscire uguale a questa) e scrivere a mano la seconda.

`NNNN_risk_dropout_audience.sql`:

```sql
ALTER TABLE "schools" ADD COLUMN "risk_dropout_audience" text DEFAULT 'class_teachers' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_risk_dropout_audience_check" CHECK ("schools"."risk_dropout_audience" in ('class_teachers', 'coordinator', 'presidenza', 'off'));
```

`NNNN+1_risk_dropout_audience_grants.sql`:

```sql
-- Grants for who reads the dropout-risk signals (STAT-1, GDPR art. 35): changed by the
-- presidenza with the other risk thresholds (school.risk_settings in audit_log). No new table:
-- schools already has its RLS; only the column grant is new.
GRANT UPDATE (risk_dropout_audience) ON schools TO registro_app;
```

`SELECT` su `schools` per `registro_app` c'è già (tutta la riga); nessun `INSERT` nuovo.

## Test da far girare con il database

- `apps/api/src/statistics/stat-1.e2e.test.ts` (nuovo): valore iniziale, scrittura solo della
  presidenza, coordinatore, presidenza, `off`, client vecchio che non manda il campo, `audit_log`.
- Aggiornati: `apps/api/src/school-settings/conf-2.e2e.test.ts` e
  `apps/api/src/school-settings/criteria.e2e.test.ts` (la risposta di `risk-settings` ha in più
  `dropoutAudience`), `apps/api/src/statistics/statistics.e2e.test.ts` (`shown`).
- Web: `apps/web/e2e/admin.e2e.ts` › «la presidenza sceglie chi vede i segnali di rischio di
  abbandono».
- Nessun test RLS nuovo: nessuna tabella nuova.

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08: valutazione d'impatto del rischio di dispersione; la scuola sceglie chi vede i segnali (STAT-1)

**Contesto.** I segnali di rischio di dispersione (`dropoutRisk`, 21/10) danno un livello a ogni
studente, quasi sempre minore, su tutte le classi: valutazione su larga scala di interessati
vulnerabili, per cui il GDPR (art. 35) chiede una valutazione d'impatto prima dell'uso. Chi li
leggeva era fisso nel codice: i docenti della classe e l'amministrazione.

**Decisione.** La valutazione d'impatto è in `docs/compliance/dpia-rischio-dispersione.md`: la
scrive il fornitore come responsabile (art. 28, par. 3, lett. f), la completa e la firma la scuola
con il parere del DPO. Come misura, la scuola sceglie chi vede i segnali: colonna
`schools.risk_dropout_audience` (`class_teachers` all'inizio, come prima; `coordinator` =
coordinatore della classe e presidenza; `presidenza`; `off` = non si calcolano), campo
`dropoutAudience` del gruppo `RISK` (`GET/POST school/risk-settings`), regola
`mayReadDropoutRisk` in `packages/domain/src/statistics.ts`. `GET classes/:id/statistics/risk`
ha in più `shown`: a chi legge la classe ma non è tra i lettori risponde `shown: false` con
l'elenco vuoto, senza calcolare nulla; `GET statistics/school` ha `dropoutShown` (con `off`,
`dropoutHigh` è 0). La cambia la presidenza da «Parametri della scuola»; ogni modifica è in
`audit_log` (`school.risk_settings`). Migrazioni NNNN-NNNN+1.

**Perché.** Minimizzazione (art. 5, par. 1, lett. c) e scelta del titolare: quanti docenti
devono vedere un livello di rischio lo decide la scuola dopo la sua valutazione, non il codice.

**Compatibilità.** Campo facoltativo in scrittura: un client che non lo manda lascia la scelta
della scuola. Valori enumerati che si aggiungono; un valore sconosciuto vale come il più stretto.
Il cruscotto del docente (`/me/today`, «studenti a rischio» per frequenza e media) resta com'è:
non usa `dropoutRisk`.

**Da valutare.** Valore iniziale più stretto (`coordinator`) se il DPO lo chiede; registrare le
letture dei segnali; informativa a studenti e famiglie.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 · STAT-1: valutazione d'impatto del rischio di dispersione (`docs/compliance/dpia-rischio-dispersione.md`, da firmare dalla scuola con il DPO) e scelta della scuola su chi vede i segnali (`schools.risk_dropout_audience`, `dropoutAudience` in `/school/risk-settings`: docenti della classe, coordinatore, presidenza, nessuno); `shown` in `GET classes/:id/statistics/risk`, `dropoutShown` in `GET statistics/school`; blocco «Assenze e rischio di abbandono» con il nuovo campo. Test: dominio (4 nuovi), e2e `stat-1.e2e.test.ts` (7), web e2e (1). Migrazioni da generare (colonna e grant). Aperto: registrare le letture, informativa.
```

## `docs/gaps.md`

STAT-1 si chiude (riga 83). Nessuna scheda nuova obbligatoria; possibili:

- registrare in `audit_log` le letture dei segnali di rischio (se il DPO lo chiede);
- modello di informativa a studenti e famiglie sui segnali di rischio.

## Da verificare

- Con il DPO della scuola pilota: base normativa precisa da citare, valore iniziale dei lettori
  (oggi quello di prima, `class_teachers`; più prudente `coordinator`), necessità della
  consultazione preventiva (art. 36), riesame periodico.
- Riferimenti citati nel documento (WP248 rev. 01, provvedimento del Garante n. 467
  dell'11/10/2018): controllare che siano ancora quelli in vigore.
- Il ruolo «presidenza» nel calcolo è `rolesWith('presidenza')`; l'«amministrazione» per
  `class_teachers` è `isAdmin` (`register.admin`, include la segreteria), come prima.
