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

## Review (adversarial, 20/11)

Checked every point of «Fatto quando» against the code and the output, not the report.

**Found and fixed** (commit `fix(api): PDFs pass veraPDF PDF/UA-1, long tables continue on the next page (A11Y-15)`):

- **No PDF passed veraPDF.** veraPDF 1.30.4 (Docker image verapdf/cli, profile `ua1`) failed all
  five documents on rule 7.21.4.2: with `subset: 'PDF/UA'` PDFKit writes a `CIDSet` for every font,
  and it misses the composite glyphs of the subset (the accented letters built from parts). The
  `CIDSet` is optional: `TaggedPdf` no longer passes `subset`, and `finish()` writes
  `pdfuaid:part 1` in the XMP itself. The test reader now reports `cidSet` and
  `expectAccessiblePdf` requires it false, so the unit tests and the four e2e catch it again.
- **A long table made one page per cell.** A pagella with 40 subjects came out as 17 pages: each
  cell past the bottom of the page opened a new page by itself, and the next cell, at the old y,
  another one. `table()` now moves a row that does not fit, whole, to a new page, under the header
  row painted again as a `Pagination` artifact (one header row in the tree); the header row never
  stays alone at the bottom. New test in `report-card-pdf.test.ts` (40 subjects: 2 pages, 3 column
  headers, 41 row headers, the debts after the table). The reader skips artifact text, as a screen
  reader does.
- After the fix veraPDF PDF/UA-1 passes on: pagella (short and 40 subjects, 2 pages), avviso,
  ricevuta, certificato (short and 60 periods, 4 pages), dichiarazione over 4 pages, decreto over
  2 pages. The command is in the decision entry of `docs/decisions.md` (updated).

**Verified as claimed:** structure tree, `Marked true`, `/Lang (it-IT)`, `DisplayDocTitle`, title,
Noto Sans embedded as CID TrueType subsets with ToUnicode (`pdffonts`), «Ștefan Łukasz Đặng»
extracted as written, TH with `/A << /O /Table /Scope /Row|Column >>`, the QR `Figure` with `Alt`
and `BBox`, `/Tabs /S` and `/StructParents` on pages. No PDF producer left outside `TaggedPdf`
(grep for application/pdf, `pdf-lib`, `encodable`). Stored acts (digital certificates, decrees)
are still served from the storage (`staff-certificates.service.ts` `pdf()`,
`staff-requests.service.ts`), so point 5 holds; a paper certificate reprinted gets the new layout
with the same words. No controller, service, schema or migration changed: tenant isolation, roles
and RLS are as before. No change in `apps/web`, `packages/ui` or the tools: no page to run axe,
keyboard, zoom or theme checks on, and no Playwright run needed.

**Still not done or not verified:**

- **Point 4 is open for certificates and decrees** (as the builder said): no HTML page with their
  text. Certificates need a JSON read over `staff_certificates.content` and a page; decrees need
  their text stored with the decree (additive column), because rebuilding it later from the
  request and today's rules could say something else than the act. The integrator should keep
  A11Y-15 open for point 4 or split it into a new card (level media).
- veraPDF is not part of `pnpm check` (Java/Docker); it was run by hand once. The machine checks do
  not cover the human Matterhorn checks (meaningful alternative text, logical heading levels as
  read aloud); a pass with NVDA or VoiceOver on the five documents is still to do.
- The HTML pages of the pagella and the pagoPA documents (point 4, already existing) were not
  re-audited here.
