# INTEGRATION NOTES: group «pdf» (A11Y-15)

Branch `worktree-wf_171b0cea-daf-5`, from main `b3bd87ea`. No migration. `docs/gaps.md`,
`docs/devlog.md` and `memory/current-task.md` were not touched: the integrator updates them.

## A11Y-15: tagged PDFs with a Unicode font

What was done, point by point of the card:

1. **Tagged PDFs (PDF/UA-1).** `pdf-lib` is replaced by PDFKit 0.21 (`tagged: true`,
   `subset: 'PDF/UA'`). A shared base, `TaggedPdf` in `apps/api/src/common/pdf.ts`, gives:
   `Document` root element, `text()` (H1/H2/P/TH/TD/LBody… as a structure element),
   `table()` (header row of `TH` with Scope Column, row headers `TH` with Scope Row, `TD`),
   `group()` (Sect, Table, TR, L, LI, Div), `block()` (Figure with `Alt` and `BBox`),
   `rule()`/`artifact()` (decorations as artifacts), `ensure()` (page breaks; a paragraph that
   flows onto the next page stays one element). Every generator rewritten on it:
   - pagella `apps/api/src/scrutiny/report-card-pdf.ts`: H1 title, grades as a real table
     (Disciplina, Voto, Ore di assenza; subject as row header; Comportamento as the last row),
     debts as H2 + list;
   - avviso pagoPA `apps/api/src/payments/payment-documents-pdf.ts`: H1, every block a `Sect` with
     its H2 (ENTE CREDITORE, DESTINATARIO AVVISO, QUANTO E QUANDO PAGARE?, DOVE PAGARE?, BANCHE E
     ALTRI CANALI), the two columns read one after the other (creditor whole, then recipient), the
     two «Dove pagare» columns as sub-sections with H3, the QR code as `Figure` with alternative
     text (notice code, what it contains), slip data as label/value pairs;
   - ricevuta pagoPA (same file): H1 and the data as a two-column table with row headers;
   - certificati e dichiarazioni `apps/api/src/staff-records/certificate-pdf.ts`: H1 title, periods
     as a list (`L`/`LI`/`Lbl`/`LBody`), the signature line as an artifact, signer in a `Div`;
   - decreti `apps/api/src/staff-requests/decree-pdf.ts`: H1 title, «IL DIRIGENTE SCOLASTICO» and
     «DECRETA» as H2 (the final «IL DIRIGENTE SCOLASTICO», the signature, stays a P), multi-page.
   The choice of the tool (PDFKit, not Chromium) is in `docs/decisions.md` (new entry at the end,
   the 2026-10-21 pdf-lib entry marked as superseded).
2. **Unicode font embedded.** Noto Sans Regular and Bold (SIL OFL 1.1) from the npm package
   `@expo-google-fonts/noto-sans` 0.4.2, resolved with `require.resolve` (so the production
   Docker image gets it from the production dependencies: no Dockerfile change), embedded as
   subset with a ToUnicode map. Covers extended Latin and Vietnamese: «Ștefan Łukasz Đặng»
   prints and extracts as written. `encodable()` and its «?» fallback are gone (also the two
   private copies in certificate-pdf.ts and decree-pdf.ts). No Helvetica left in the files.
3. **Title and language.** Every PDF: `/Lang (it-IT)`, `ViewerPreferences/DisplayDocTitle true`,
   `dc:title` and `pdfuaid:part 1` in the XMP metadata, `MarkInfo/Marked true`.
4. **Content also as an accessible HTML page.** Already true for the pagella
   (`apps/web/src/components/report-card.tsx`) and for the avviso and ricevuta pagoPA
   (`apps/web/src/components/payment-documents.tsx`, from `?format=json`). **Not done** for
   certificates and decrees: the web lists them and downloads the PDF, but there is no page with
   their text (a decree's paragraphs are not stored, only the PDF). See «Left» below.
5. **Already issued PDFs do not change.** Digital certificates and decrees are served from the
   storage with their fingerprint (unchanged code path; `pers-11.e2e` still checks the sha256 of
   the served file against the stored one). Paper certificates are reprinted from their saved
   content: same words, new layout. Same content gives the same bytes (fixed file dates and
   deterministic PDF ID): tested for certificates and decrees.

### Files touched

- `apps/api/src/common/pdf.ts` (rewritten: `TaggedPdf`, `FONT_FILES`; kept `A4`, `italianDate`,
  `italianInstant`, `euroText`; removed `encodable`)
- `apps/api/src/scrutiny/report-card-pdf.ts`, `apps/api/src/payments/payment-documents-pdf.ts`,
  `apps/api/src/staff-records/certificate-pdf.ts`, `apps/api/src/staff-requests/decree-pdf.ts`
- `apps/api/test/pdf-ua.ts` (new): a small reader of the API's PDFs: catalog marks, XMP, fonts,
  text through the ToUnicode maps, structure tree in reading order with the text of each element,
  untagged content count; `expectAccessiblePdf(bytes, title)` and `readAloud(report)`
- tests: `apps/api/src/scrutiny/report-card-pdf.test.ts` (new),
  `apps/api/src/payments/payment-documents-pdf.test.ts`,
  `apps/api/src/staff-records/certificate-pdf.test.ts`,
  `apps/api/src/staff-requests/decree-pdf.test.ts`; e2e through the real endpoints:
  `apps/api/src/scrutiny/outcomes.e2e.test.ts`, `apps/api/src/payments/pag-3.e2e.test.ts`,
  `apps/api/src/staff-records/pers-11.e2e.test.ts`, `apps/api/src/staff-requests/pers-12.e2e.test.ts`
- `apps/api/package.json`, `pnpm-lock.yaml`: + `pdfkit` 0.21.0, + `@expo-google-fonts/noto-sans`
  0.4.2, + dev `@types/pdfkit` 0.17.7, − `pdf-lib`
- docs: `docs/decisions.md` (new entry), `apps/api/AGENTS.md` (rule for new PDFs),
  `docs/tasks/DOC-7.md` (no more `encodable` in its file list)

### Tests

Each generator test checks, through `expectAccessiblePdf`: structure tree, `Marked true`, `it-IT`,
`DisplayDocTitle`, title, `pdfuaid:part 1`, every font embedded and no standard Type 1, zero text or
paths outside a tagged element or an artifact, no glyph without text, root `Document`, an H1, and
all the text on the pages inside the tree. Then per document: the name «Ștefan Łukasz Đặng»
extracted as written (not «?tefan»), the table structure and header scopes (pagella, ricevuta),
the QR `Figure` with its `Alt` and the reading order of the two columns (avviso), the list of
periods and the same bytes twice (certificate), a decree over two pages with one paragraph split
across them read whole, and the H2 headings. All of these fail on the old pdf-lib output (no
structure tree, Helvetica, «?»). The four e2e suites assert the same marks on the PDFs served by
the endpoints. Rendering checked by eye with `pdftoppm`, text with `pdftotext`/`pdffonts` (local
poppler; not part of the checks).

Run: `pnpm --filter @registro/api exec vitest run src/scrutiny/report-card-pdf.test.ts
src/payments/payment-documents-pdf.test.ts src/staff-records/certificate-pdf.test.ts
src/staff-requests/decree-pdf.test.ts`, and the e2e above on a test database (here
`registro_test_a11y_pdf` on 5433).

## Left

- **veraPDF / PAC** not run: no Java validator here. `apps/api/test/pdf-ua.ts` checks the main Matterhorn
  points but is not a validator; someone should run veraPDF with the PDF/UA-1 profile once on the
  five documents (a candidate card).
- **Point 4 for certificates and decrees**: a page in the register with the text of a certificate
  (from `staff_certificates.content`, needs a JSON endpoint) and of a decree (its paragraphs are not
  stored: either store `StaffDecreeText` with the decree or rebuild it from the request). A new
  card, level media.
- The audit `docs/compliance/audit-accessibilita-2026-11-20.md` still lists G14, M22, L15 as open:
  the integrator can mark them closed with A11Y-15.
