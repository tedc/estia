# PERS-11 — Certificati di servizio e dichiarazioni del personale

- Priorità: P1
- Area: Segreteria digitale › Personale
- Livello: media
- Chi: —
- File: il modulo `staff-records` (dopo PERS-8), sul modello di
  `apps/api/src/scrutiny/report-card-pdf.ts`; pulsante nel fascicolo
- Esempio: il PDF della pagella `apps/api/src/scrutiny/report-card-pdf.ts`
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: dal fascicolo la segreteria produce in PDF il certificato di servizio (periodi,
  qualifica, ore) e una dichiarazione libera da modello, li registra a protocollo in uscita e li
  manda alla persona; il personale li chiede dallo sportello (`staff-requests`, un tipo nuovo)

Fatto il 8/11: tabella `staff_certificates` (`scf_`, annullamento con motivo) con `GET`/`POST staff-records/:userId/certificates`, `GET staff-certificates/:id/pdf`, `POST staff-certificates/:id/cancel`, `GET staff-certificates/requests`; `servicePeriods`, `fillDeclaration`, `staffCertificateForm` nel dominio; documento informatico (PDF nello storage con impronta) o su carta (stampato e firmato a mano) come sceglie la scuola nel gruppo `STAFF_CERTIFICATES` (`schools.staff_certificate_policy`, blocco in Parametri, con chi firma e i modelli); tipo `certificate` dello sportello evaso dalla segreteria; blocco nel fascicolo. Migrazione da generare: vedi INTEGRATION-NOTES.md del branch.
