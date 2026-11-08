# INTEGRATION-NOTES — TXT-4 (branch card/txt-4)

Pubblicazione delle adozioni dei libri di testo ed esportazione per librerie ed editori.
Nessun file in `packages/db/drizzle/`: le migrazioni le genera l'integratore.

## Migrazioni (dopo la 0191)

Solo colonne di `schools` (nessuna tabella nuova, quindi nessuna nuova policy RLS:
`schools` ha già la sua). Schema Drizzle: `packages/db/src/schema/schools.ts`.

`0192_textbook_publication.sql` (generata da drizzle-kit, da confrontare con questa):

```sql
ALTER TABLE "schools" ADD COLUMN "textbook_public_lists" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_public_prices" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_public_recommended" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_export_separator" text DEFAULT 'semicolon' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_export_separator_check" CHECK ("schools"."textbook_export_separator" in ('semicolon', 'comma', 'tab'));
```

`0193_textbook_publication_rls.sql` (scritta a mano):

```sql
-- The school's choices on publishing its adopted books (TXT-4): changed by the presidenza
-- (POST /school/textbook-publication-settings), every change in audit_log. The public page reads
-- them under the tenant policies of the school found by registro_public_school.
GRANT UPDATE (textbook_public_lists, textbook_public_prices, textbook_public_recommended, textbook_export_separator) ON schools TO registro_app;
```

Nessun `GRANT SELECT, INSERT` nuovo: `registro_app` legge già `schools`, `textbook_adoptions`,
`subjects`, `courses`, `school_years`.

Dopo la migrazione: `packages/db/src/textbook-publication.test.ts` (valori iniziali, check del
separatore, nessuna scrittura da un'altra scuola) e `apps/api/src/textbooks/txt-4.e2e.test.ts`
(pagina pubblica senza accesso, CSV, scelte della presidenza). E2e web: `apps/web/e2e/admin.e2e.ts`
› «libri di testo: la presidenza sceglie cosa pubblicare…».

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Libri adottati sulla pagina pubblica e CSV delle adozioni (TXT-4)

Gli elenchi dei libri approvati dal collegio, per classe (anno di corso, sezione, indirizzo),
sono pubblici in `GET /public/schools/:codice/textbooks` e in `/scuole/[codice]/libri`, letti
come l'albo: la scuola trovata con `registro_public_school`, tutto sotto le sue policy, e solo i
campi del libro (mai chi l'ha proposto o deciso, mai il riferimento della delibera). Le proposte
non approvate, le respinte e le ritirate non escono mai. Il raggruppamento è per le chiavi
dell'adozione, non per le classi dell'anno: i libri dell'anno prossimo si pubblicano anche prima
che le classi esistano.
Il CSV delle adozioni (`GET textbook-adoptions/export`, il personale) ha una riga per libro e
classe: codice meccanografico, anno di corso, sezione, codice e nome dell'indirizzo, materia,
ISBN, autori, titolo, editore, prezzo con la virgola, «Sì»/«No» per nuova adozione, da acquistare
(= obbligatorio) e consigliato. Niente scelta fissa: la scuola decide se pubblicare, se mostrare
prezzi e consigliati e il separatore (`semicolon`, `comma`, `tab`), in Parametri
(`/school/textbook-publication-settings`); all'inizio tutto pubblico con il punto e virgola.
`toCsv` accetta ora il separatore (`;` resta il valore di sempre).
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — TXT-4: libri adottati per classe sulla pagina pubblica (`/scuole/[codice]/libri`,
  `GET /public/schools/:codice/textbooks`) e CSV delle adozioni (`GET textbook-adoptions/export`);
  scelte della scuola in Parametri (pubblicare, prezzi, consigliati, separatore). Migrazioni 0192
  (4 colonne su `schools` e check) e 0193 (grant di colonna). Test: dominio 561 verdi, e2e API e
  test RLS scritti (saltati senza database). Aperto: il tracciato AIE da verificare.
```

## `docs/gaps.md`

Segnare TXT-4 come fatta.

## Da verificare

- **Tracciato della comunicazione delle adozioni**: le colonne del CSV seguono i campi che le
  scuole comunicano di solito (AIE: codice scuola, classe, sezione, combinazione/indirizzo,
  disciplina, ISBN, autore, titolo, editore, prezzo, nuova adozione, da acquistare, consigliato),
  ma il tracciato esatto in uso (ordine, nomi delle colonne, codici, «volume», «in possesso»)
  non è verificato. Se serve, diventa un altro parametro della scuola (ordine delle colonne) o un
  secondo formato.
- **«Da acquistare»**: oggi coincide con «obbligatorio». Un libro confermato già in possesso degli
  studenti dagli anni precedenti (es. volume unico per il triennio) andrebbe «No»: manca il dato
  nell'adozione (una colonna futura su `textbook_adoptions`).
- **Pubblicazione all'inizio attiva**: le adozioni deliberate sono atti pubblici e la nota annuale
  del Ministero chiede di pubblicarle sul sito della scuola; da confermare. La scuola può
  spegnerla in Parametri.

## Altro

- `apps/api/src/albo/public.service.ts`: la ricerca della scuola per codice è ora una funzione
  esportata (`publicSchool`), usata anche da `apps/api/src/textbooks/public-textbooks.service.ts`; nessun
  cambio di comportamento.
- Rotte pubbliche sotto `/public/`: valgono già CORS aperto e limite per indirizzo (`main.ts`).
