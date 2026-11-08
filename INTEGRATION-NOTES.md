# Integration notes — TXT-2 (branch card/txt-2)

I libri dello studente e della classe, con i collegamenti digitali e i codici di attivazione.

## Migrazione (da generare e rivedere: due file come 0141/0142)

Lo schema Drizzle è già aggiornato (`packages/db/src/schema/schools.ts`,
`packages/db/src/schema/textbooks.ts`). Nessun file in `packages/db/drizzle/`: il numero lo sceglie
chi integra (dopo l'ultimo, oggi `0185`). Se TXT-1 entra prima, il formato tocca la stessa tabella
`textbook_adoptions`: generare dopo, una migrazione per volta.

### `01xx_textbook_links.sql` (schema)

```sql
-- TXT-2: the book list of students and families.
ALTER TABLE schools ADD COLUMN textbook_families_see_recommended boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE schools ADD COLUMN textbook_activation_codes boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE textbook_adoptions ADD COLUMN digital_url text;--> statement-breakpoint
ALTER TABLE textbook_adoptions ADD CONSTRAINT textbook_adoptions_digital_url_check
  CHECK (digital_url IS NULL OR (digital_url ~ '^https://' AND length(digital_url) <= 500));--> statement-breakpoint
CREATE TABLE textbook_activation_codes (
  id text PRIMARY KEY NOT NULL,
  school_id text NOT NULL REFERENCES schools(id),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  student_id text NOT NULL,
  adoption_id text NOT NULL,
  code text NOT NULL,
  saved_by text NOT NULL REFERENCES users(id),
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT textbook_activation_codes_school_id_id_unique UNIQUE (school_id, id),
  CONSTRAINT textbook_activation_codes_code_check CHECK (length(trim(code)) BETWEEN 1 AND 100),
  CONSTRAINT textbook_activation_codes_student_fk FOREIGN KEY (school_id, student_id)
    REFERENCES students(school_id, id),
  CONSTRAINT textbook_activation_codes_adoption_fk FOREIGN KEY (school_id, adoption_id)
    REFERENCES textbook_adoptions(school_id, id)
);--> statement-breakpoint
CREATE UNIQUE INDEX textbook_activation_codes_unique
  ON textbook_activation_codes (student_id, adoption_id);
```

(Meglio generarla con `drizzle-kit generate` dallo schema e confrontarla con questa: nomi dei
vincoli e ordine delle colonne devono coincidere con lo schema TS.)

### `01xx_textbook_links_rls.sql` (RLS, grant, guardia)

```sql
-- RLS and grants for TXT-2. The activation code is not an act of the register: who keeps it
-- (the student or the family) changes and removes it; every change is in audit_log without the code.
SELECT registro_enable_tenant_rls('textbook_activation_codes'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON textbook_activation_codes TO registro_app;--> statement-breakpoint
GRANT UPDATE (code, saved_by, updated_at) ON textbook_activation_codes TO registro_app;--> statement-breakpoint
GRANT UPDATE (digital_url) ON textbook_adoptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (textbook_families_see_recommended, textbook_activation_codes) ON schools TO registro_app;--> statement-breakpoint

-- Decided once, but the digital link is not part of what the board decided: it may change.
CREATE OR REPLACE FUNCTION registro_guard_adoption_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'proposed'
     AND (to_jsonb(NEW) - 'digital_url') IS DISTINCT FROM (to_jsonb(OLD) - 'digital_url') THEN
    RAISE EXCEPTION 'adoption already decided' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
```

Note: l'upsert del codice (`INSERT … ON CONFLICT (student_id, adoption_id) DO UPDATE`) vuole
SELECT, INSERT e UPDATE delle colonne scritte: coperti sopra. Il `DELETE` serve a togliere il codice.

Test da far girare con il database: `packages/db/src/textbooks.test.ts` (link dopo la decisione,
codici tra scuole, unicità, cancellazione), `apps/api/src/textbooks/student-books.e2e.test.ts`,
`apps/api/src/textbooks/textbooks.e2e.test.ts`; `core-model.test.ts` controlla la RLS della tabella nuova.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — I libri dello studente: collegamento digitale e codici di attivazione (TXT-2)

Studente e famiglia vedono i libri adottati della classe in `GET students/:id/textbooks`, con il
totale degli obbligatori e quello dei consigliati e il collegamento alla versione digitale o alla
piattaforma dell'editore. Il collegamento (`textbook_adoptions.digital_url`, solo `https://`) è
l'unica colonna dell'adozione che cambia dopo la delibera: non fa parte di ciò che il collegio ha
deciso; lo mettono chi ha proposto il libro, i docenti della materia o la segreteria, e ogni
modifica va in `audit_log`. Il codice di attivazione (`textbook_activation_codes`) non è un atto:
lo salvano, cambiano e tolgono lo studente o la famiglia, lo vedono solo loro (mai il personale), e
`audit_log` registra l'azione senza il codice. Se mostrare anche i libri consigliati e se tenere i
codici nel registro sono scelte della scuola (`/school/textbook-list-settings`, entrambe vere
all'inizio, come prima); i docenti vedono sempre l'elenco intero della classe. Il formato del libro
arriva con TXT-1.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — feat: i libri dello studente e della classe (TXT-2): `GET students/:id/textbooks` con totali di obbligatori e consigliati, collegamento digitale sull'adozione (`POST textbook-adoptions/:id/digital-link`, anche dopo la delibera), codici di attivazione solo per studente e famiglia (`textbook_activation_codes`), scelte della scuola in `/school/textbook-list-settings`; pagine `famiglia/[sid]/libri` e `classi/[id]/libri`, aperta dall'ora di lezione. Migrazione da generare (colonne su `schools` e `textbook_adoptions`, tabella nuova con RLS, guardia della decisione aggiornata). Test DB ed e2e da far girare. Aperto: il formato (TXT-1).
```

## `docs/gaps.md`

Togliere la riga di TXT-2 (o segnarla fatta) dalla tabella delle schede.

## Aperto e da verificare

- **Formato del libro** (cartaceo, misto, digitale): la scheda lo chiede nell'elenco, ma il campo
  non esiste ancora; lo aggiunge TXT-1 (card/txt-1). Quando entra, `BookList`
  (`apps/web/src/components/book-list.tsx`) deve mostrarlo: `AdoptionSchema` lo porta già a tutte le
  risposte, quindi basta una riga nella web.
- **Da verificare**: se mostrare i consigliati alle famiglie e se tenere i codici di attivazione nel
  registro sono decisioni del collegio o del consiglio d'istituto; oggi le cambia la presidenza in
  Parametri › «Libri di testo per studenti e famiglie», con i valori di prima (entrambi sì).
- **Da verificare** (privacy): il codice di attivazione è un dato acquistato dalla famiglia; è
  conservato in chiaro come il resto dei dati dello studente. Se il DPO chiede la cifratura a riposo
  o un tempo di conservazione (fine dell'anno scolastico), è un lavoro a parte.
- Le pagine web non hanno ancora un test Playwright (`apps/web/e2e/`): un flusso «la famiglia salva
  il codice» si può aggiungere con la scuola di prova quando c'è il database.
