# DOC-6 — Documenti su carta: stampa, consegna su carta e scansione

- Priorità: P1
- Area: Documenti › Forme ibride
- Livello: media
- Chi: —
- File: `apps/web/src/components/print-sheet.tsx` (HYB-1), `apps/api/src/common/paper-records.ts`
  (`requirePaperRecord`, `cancelStandingPaperRecord`), `paperRecordColumns()` in `packages/db/src/schema/columns.ts`,
  `ActChannel` in `packages/domain/src/paper-or-register.ts`, gli allegati in `apps/api/src/attachments/owner-access.ts`
- Esempio: le risposte su carta ai moduli delle famiglie (HYB-2) e le firme su carta dei piani (HYB-6)
- Controllo: e2e dell'API (consegna su carta registrata e annullata, scansione allegata) e della webapp con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ridurre all'osso i documenti fatti a mano. La regola del repository resta: ogni
flusso è ibrido, e la scuola sceglie per ogni modello se vale il registro, la carta o tutti e due.

Fatto quando:

1. **Canale per modello**, scelto dalla scuola con `ActChannel` (valore iniziale: registro).
2. **Stampa** di qualunque documento compilato con il foglio stampabile: intestazione della scuola, sezioni,
   righe per le firme richieste. Anche il modulo vuoto da compilare a mano.
3. **Consegna su carta**: la segreteria registra «consegnato su carta il … a …» con `paperRecordColumns()`,
   autore e data; si annulla con motivo, non si cancella. Nel cruscotto di DOC-4 conta come consegna.
4. **Scansione**: si allega il foglio firmato al documento; i permessi sono quelli del documento.
5. **Firme su carta** per le firme richieste dal modello (per esempio i rappresentanti degli studenti sul
   programma svolto), registrate come in HYB-6.
