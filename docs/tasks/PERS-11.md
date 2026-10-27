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
