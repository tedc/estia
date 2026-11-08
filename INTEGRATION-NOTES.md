# DEL-1: votazione segreta. Note per l'integrazione

Branch card/del-1. Non ho toccato database, `.env`, `packages/db/drizzle/`. Lo schema Drizzle
è cambiato in `packages/db/src/schema/{enums,deliberations,schools}.ts`.

## Migrazione

Va generata con `pnpm --filter @registro/db db:generate` (due file, come al solito: struttura e
RLS/permessi) e rivista. Il risultato atteso è questo SQL.

Struttura (`01xx_deliberation_secret_vote.sql`):

```sql
CREATE TYPE "public"."voting_mode" AS ENUM('open', 'secret');--> statement-breakpoint
ALTER TABLE "deliberations" ADD COLUMN "voting" "voting_mode" DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "deliberations" ADD COLUMN "blank_ballots" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "deliberations" ADD COLUMN "invalid_ballots" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "blank_ballots_rule" text DEFAULT 'not_counted' NOT NULL;--> statement-breakpoint
ALTER TABLE "deliberations" DROP CONSTRAINT "deliberations_votes_check";--> statement-breakpoint
ALTER TABLE "deliberations" DROP CONSTRAINT "deliberations_outcome_check";--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_votes_check" CHECK ("deliberations"."votes_for" >= 0 and "deliberations"."votes_against" >= 0 and "deliberations"."abstentions" >= 0 and "deliberations"."blank_ballots" >= 0 and "deliberations"."invalid_ballots" >= 0 and "deliberations"."votes_for" + "deliberations"."votes_against" + "deliberations"."abstentions" + "deliberations"."blank_ballots" + "deliberations"."invalid_ballots" between 1 and "deliberations"."present_count" and "deliberations"."present_count" <= "deliberations"."members_count");--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_outcome_check" CHECK (("deliberations"."voting" = 'open' and "deliberations"."blank_ballots" = 0 and "deliberations"."invalid_ballots" = 0 and (("deliberations"."votes_for" > "deliberations"."votes_against" and "deliberations"."outcome" = 'approved') or ("deliberations"."votes_for" < "deliberations"."votes_against" and "deliberations"."outcome" = 'rejected') or ("deliberations"."votes_for" = "deliberations"."votes_against" and ("deliberations"."outcome" = 'rejected' or ("deliberations"."decided_by_chair" and "deliberations"."chair_vote" = 'for'))))) or ("deliberations"."voting" = 'secret' and "deliberations"."chair_vote" is null and not "deliberations"."decided_by_chair" and ("deliberations"."outcome" = 'rejected' or "deliberations"."votes_for" > "deliberations"."votes_against")));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_blank_ballots_rule_check" CHECK ("schools"."blank_ballots_rule" in ('not_counted', 'counted'));
```

Le due CHECK si sostituiscono (drop e add): non è puramente additiva, ma le righe esistenti hanno
`voting = 'open'` e schede a 0, quindi soddisfano le nuove regole esattamente come le vecchie
(il ramo `open` è identico al controllo precedente). Nessun dato riscritto.

Permessi (`01xx_deliberation_secret_vote_rls.sql`):

```sql
-- Secret votes (DEL-1): the new columns of deliberations are written with the row (the table
-- already has GRANT SELECT, INSERT to registro_app, 0077) and never updated. Blank ballots in a
-- secret vote are a choice of the school's regulations, changed by the presidenza.
GRANT UPDATE (blank_ballots_rule) ON schools TO registro_app;
```

Nessuna tabella nuova, quindi niente `registro_enable_tenant_rls`. `deliberations` ha già RLS e
`GRANT SELECT, INSERT` a livello di tabella (le colonne nuove sono comprese); `UPDATE` resta
limitato alle colonne dell'annullamento, quindi `voting` e le schede non si cambiano mai.

## Test da lanciare con il database

- `packages/db/src/deliberations.test.ts`: nuovi casi su schede, voto segreto e parità.
- `apps/api/src/deliberations/del-1.e2e.test.ts`: tolto lo skip (ora `skipIf(!HAS_TEST_DATABASE)`);
  aggiunto un terzo punto all'ordine del giorno e un terzo caso: `ballots_not_allowed` nel palese e
  `blankBallotsRule: 'counted'` che respinge 2 favorevoli, 1 contrario, 2 bianche.
- Restano da verificare verdi: `deliberations.e2e.test.ts` (`body_role_required`, `not_a_member`),
  `conf-8.e2e.test.ts`, `apps/api/src/school-settings/criteria.e2e.test.ts` (il gruppo `DELIBERATIONS` ora legge
  anche `blankBallotsRule`; i test usano `toMatchObject`/POST, non dovrebbero cambiare).
- `apps/web/e2e/admin.e2e.ts` registra una delibera: il nuovo campo «Votazione» parte da «Palese».

## Voce per docs/decisions.md

```markdown
## 2026-11-08 — Votazione segreta delle delibere (DEL-1)

Una delibera si vota in modo palese (default) o a scrutinio segreto (`voting` su `deliberations`).
Nel segreto si registrano solo i totali: favorevoli, contrari, astenuti, schede bianche e nulle,
tutti insieme non più dei presenti. Il voto di nessuno è noto, quindi il voto del presidente non
prevale (`chair_vote_not_allowed`): in parità la proposta è respinta, qualunque sia la regola della
scuola sulla parità, che vale solo per il voto palese (D.Lgs. 297/1994, art. 37, c. 3). Le schede
nulle non contano mai; le schede bianche per default non contano tra i voti validamente espressi
(come gli astenuti), ma la scuola può scegliere che contino (`schools.blank_ballots_rule`,
`deliberation-settings`), perché i regolamenti degli organi lo decidono in modi diversi. Il
controllo `deliberations_outcome_check` nel segreto vuole solo che un'approvazione abbia più
favorevoli che contrari: con le schede bianche contate una respinta con più favorevoli è coerente.
Chi scrive il verbale sceglie il tipo di votazione; il registro non decide quando il voto deve
essere segreto.

Da verificare: quando il voto deve essere segreto (votazioni che riguardano persone: comitato di
valutazione, tutor, commissioni) secondo il D.Lgs. 297/1994 e i regolamenti degli organi; se le
schede bianche contino tra i voti validamente espressi nella prassi prevalente; se serva impedire
il voto segreto per certi tipi di organo (oggi è ammesso per tutti).
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 — DEL-1 votazione segreta: `voting` `open`|`secret` sulla delibera con schede bianche e
  nulle, niente voto del presidente nel segreto (`chair_vote_not_allowed`) e parità respinta; riga del
  verbale «a scrutinio segreto»; `blankBallotsRule` della scuola in `deliberation-settings` e nel blocco
  «Organi collegiali» di Parametri; campo «Votazione» nel modulo della delibera. Dominio 560 test verdi,
  e2e `del-1` senza skip (3 casi) e casi nuovi nel test del database da lanciare con Postgres.
  Migrazione da generare (INTEGRATION-NOTES.md del branch card/del-1).
```

## docs/gaps.md

Chiudere la scheda DEL-1 (segnata come fatta in `docs/tasks/DEL-1.md`).

## Aperto

- «Da verificare» sopra: quando il voto è segreto e come si contano le schede bianche.
- Il registro non limita il voto segreto a certi organi né a certi argomenti: se una scuola lo
  chiedesse, sarebbe un altro parametro (`secretVotingFor: BodyKind[]`).
- La scheda nomina una nuova voce in `docs/decisions.md`: testo sopra.
