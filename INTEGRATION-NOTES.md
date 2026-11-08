# Note d'integrazione: PAG-3 (avviso pagoPA stampabile con codice QR e ricevuta)

Ramo: card/pag-3. Nessun file in `packages/db/drizzle/` e nessun database toccato: la migrazione
la genera e la rivede l'integratore.

## Migrazione

Solo additiva: quattro colonne di `schools`, tutte nullable e senza default (null = non ancora
scelto: l'avviso non si stampa finché manca il codice fiscale), più un vincolo di formato. Lo
schema Drizzle è già aggiornato in `packages/db/src/schema/schools.ts`.

Schema (prima migrazione, da generare con `pnpm --filter @registro/db db:generate` e confrontare):

```sql
ALTER TABLE "schools" ADD COLUMN "payment_creditor_name" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "payment_creditor_tax_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "payment_cbill_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "payment_creditor_info" text;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_payment_creditor_check" CHECK (("schools"."payment_creditor_tax_code" is null or "schools"."payment_creditor_tax_code" ~ '^[0-9]{11}$') and ("schools"."payment_cbill_code" is null or "schools"."payment_cbill_code" ~ '^[A-Z0-9]{5}$'));
```

Permessi (seconda migrazione, scritta a mano come `0193_substitution_signatures_rls.sql`):

```sql
-- The school as creditor on its pagoPA notices (PAG-3): four columns of schools, written by the
-- DSGA and the dirigente through the API (every change in audit_log as school.payment_settings).
GRANT UPDATE (payment_creditor_name, payment_creditor_tax_code, payment_cbill_code, payment_creditor_info) ON schools TO registro_app;
```

Nessuna tabella nuova: la RLS di `schools` resta quella che c'è (`registro_enable_tenant_rls` non
serve). `SELECT` su `schools` per `registro_app` c'è già. Test del database:
`packages/db/src/payment-creditor.test.ts` (scrittura dell'app, vincolo, nessuna scuola vede o
cambia il creditore di un'altra).

## Test da lanciare con il database di test

- `apps/api/src/payments/pag-3.e2e.test.ts` (tolto lo skip: avviso PDF e JSON, `creditor_missing`,
  `not_your_student`, ricevuta solo se pagato, chi scrive il creditore, avviso annullato o pagato)
- `apps/api/src/school-settings/criteria.e2e.test.ts` (nuovo gruppo `payment-settings`)
- `apps/api/src/payments/payments.e2e.test.ts` (permessi negati: devono restare verdi;
  `forStudent` ora usa `requireVisible`, lo stesso controllo spostato in un metodo)
- `packages/db/src/payment-creditor.test.ts`
- e2e della webapp: `apps/web/e2e/admin.e2e.ts` › «pagamenti: …» ora fa salvare al dirigente il
  codice fiscale della scuola e apre l'avviso con il codice QR dalla pagina della famiglia.

## Voce per docs/decisions.md

```markdown
## 2026-11-08 — Avviso pagoPA stampabile e ricevuta: la scuola è l'ente creditore, il QR lo fa il registro

**Decisione.** L'avviso di pagamento (`GET /payment-notices/:id/document`) e la ricevuta
(`GET /payment-notices/:id/receipt`) esistono in PDF A4, da stampare o conservare, e in JSON
(`?format=json`) per la webapp e i client: la famiglia lo apre sul telefono con il codice QR o lo
scarica e lo stampa. L'ente creditore è una scelta della scuola (`GET`/`POST
/school/payment-settings`: nome stampato, `null` = il nome della scuola; codice fiscale a 11 cifre;
codice CBILL; contatti dell'ufficio), la scrivono il DSGA e il dirigente; senza codice fiscale
l'avviso non si stampa (`creditor_missing`). Il codice QR contiene
`PAGOPA|002|<codice avviso>|<CF ente>|<importo in centesimi>` (specifiche dell'«Avviso di
pagamento» di PagoPA S.p.A.), livello di correzione M, almeno versione 4 (33×33 moduli). Il PDF
segue le sezioni dell'avviso pagoPA (oggetto, ente creditore e destinatario, quanto e quando, dove
pagare, bollettino con QR, codice avviso, CF ente, CBILL) con `pdf-lib` come la pagella.

**Perché.** Senza avviso stampabile chi non usa l'app IO o l'home banking non può pagare in posta,
in banca o dal tabaccaio. Il codice QR è generato da un codificatore puro scritto nel dominio
(`packages/domain/src/qr-code.ts`, ISO/IEC 18004, modo byte, versioni 1–10, sul modello del
codificatore di riferimento di Project Nayuki, MIT) invece di una dipendenza nuova: poche centinaia
di righe, nessun dato che esce dal server, provato con i vettori dello standard e letto da un
lettore di codici vero (BarcodeDetector di Chrome) per tutti i livelli e le versioni 1, 2, 4, 6–8
e 10. Un avviso pagato non si ristampa (`notice_paid`: c'è la ricevuta), uno annullato nemmeno
(`notice_cancelled`). La ricevuta è l'attestazione della scuola di ciò che il partner ha
comunicato; la ricevuta telematica pagoPA resta al canale con cui si è pagato.
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 — PAG-3: avviso pagoPA stampabile (PDF A4 e JSON con codice QR `PAGOPA|002|…`) e ricevuta del pagamento; la scuola come ente creditore in `/school/payment-settings` (DSGA e dirigente, blocco in `/segreteria/pagamenti`); la famiglia apre l'avviso con il QR e scarica PDF e ricevuta. Codificatore QR puro nel dominio, letto da un lettore vero. Test: dominio 12 nuovi, API 3 (PDF) + e2e PAG-3 tolto dallo skip (4 casi) + gruppo in criteria.e2e, db 2, web 2 + e2e esteso. Migrazione: quattro colonne di `schools` e `GRANT UPDATE` (note d'integrazione). Aperto: modello grafico ufficiale pagoPA (logo, impaginazione), Data Matrix di Poste, piano rateale su un solo avviso.
```

## Da verificare

- **Formato del codice QR.** Contenuto `PAGOPA|002|codice avviso|CF ente|importo in centesimi`,
  livello M, versione 4 minima: presi dalla specifica dell'avviso pagoPA citata nella scheda, non
  riletti sul documento ufficiale in vigore. Sono costanti dello standard in
  `packages/domain/src/payment-documents.ts` (`PAGOPA_QR`, `pagoPaQrPayload`), non scelte della scuola.
- **Impaginazione ufficiale.** Il PDF segue le sezioni dell'avviso pagoPA ma non ne riproduce il
  modello grafico (logo pagoPA, logo dell'ente, misure del bollettino). Il logo pagoPA ha regole
  d'uso: va chiesto al partner tecnologico o a PagoPA S.p.A. se si può stampare.
- **Data Matrix per Poste.** L'avviso pagoPA prevede anche il bollettino postale con Data Matrix
  quando l'ente ha un conto corrente postale: non fatto (servirebbe il numero di conto e un
  codificatore Data Matrix). Una scheda nuova se una scuola lo chiede.
- **Cifra di controllo del codice fiscale della scuola.** Si controlla solo che sia di 11 cifre: la
  specifica dei test usa `80012345678`, che non ha la cifra di controllo giusta. Se si vuole la
  verifica, la si aggiunge in `checkCreditorTaxCode` e si cambiano i dati dei test.
- **Chi scrive il creditore.** Il DSGA e il dirigente (`writers: ['principal', 'dsga']` in
  `apps/api/src/school-settings/criteria.ts`), non tutta la presidenza né la segreteria che emette
  gli avvisi: è una scelta mia, da confermare.
- **Caratteri fuori da WinAnsi.** Come la pagella, i nomi con lettere che Helvetica non ha (per
  esempio «Ł») escono come «?» nel PDF; nel JSON e a schermo sono giusti. Servirà un font
  incorporato (Titillium Web) per tutti i PDF.

## Altro

- `apps/api/src/common/pdf.ts`: `encodable`, `italianDate`, `A4` spostati dalla pagella
  (`apps/api/src/scrutiny/report-card-pdf.ts`) per riusarli; più `italianInstant` ed `euroText`.
- In `docs/gaps.md` va chiusa la riga di PAG-3.
