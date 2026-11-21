# DOC-7 — Il documento in PDF, DOCX e ODT

- Priorità: P1
- Area: Documenti › Esportazione
- Livello: media
- Chi: —
- File: la base dei PDF in `apps/api/src/common/pdf.ts` (`TaggedPdf`, PDF/UA con Noto Sans, A11Y-15), i PDF fatti a mano
  in `apps/api/src/scrutiny/report-card-pdf.ts` e `apps/api/src/staff-requests/decree-pdf.ts`, i tipi di file in
  `packages/domain/src/files.ts`
- Esempio: il decreto in PDF delle richieste del personale (PERS-12)
- Controllo: test del renderer (sezioni, tabella, caratteri accentati, pagine lunghe), e2e dell'API che scarica
  il file, poi `pnpm check`

Deciso dall'umano il 20/11: i documenti si fanno nel registro. Ma servono ancora come file: per la carta, per
il sito della scuola, per l'albo, per chi li chiede fuori.

Fatto quando:

1. **Un renderer generico** da sezioni a PDF sopra `apps/api/src/common/pdf.ts`: intestazione della scuola,
   titolo, sezioni, paragrafi, tabelle, righe delle firme, numero di pagina. Niente PDF scritto a mano per tipo.
2. **Il PDF di un documento approvato è fisso**: si genera una volta, si salva come allegato con la sua impronta
   sha256, e serve al protocollo (DOC-5) e all'albo.
3. **DOCX e ODT** per chi deve ancora mettere mano al file fuori: stesse sezioni. Scegliere la libreria (licenza
   compatibile con AGPL-3.0, senza servizi esterni) e scriverlo in `docs/decisions.md`.
4. **Versione accessibile**: PDF con testo vero (non immagine), lingua italiana, titoli in ordine.
5. Un tasto «Scarica» nella pagina del documento, con il formato scelto.
