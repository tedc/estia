# ORD-11 — Il documento di valutazione di ogni ordine

- Priorità: P1
- Area: Scrutinio › Pagella
- Livello: media
- Chi: —
- File: `apps/web/src/components/report-card.tsx`, il PDF in `apps/api/src/scrutiny/report-card-pdf.ts`,
  le ricevute `apps/web/src/components/report-card-receipts.tsx`, la stampa `apps/web/src/components/print-sheet.tsx`
- Esempio: la pagella delle superiori in `apps/api/src/scrutiny/report-card-pdf.ts`
- Controllo: test del PDF per primaria, media e superiori, e2e della webapp con `expectAccessible`, poi
  `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Il documento di valutazione della primaria ha i
giudizi e il comportamento a giudizio; quello della media ha i voti e il comportamento in decimi; nessuno
dei due ha il credito. Dopo ORD-9 e ORD-10.

Fatto quando:

1. Il documento prende **colonne e intestazione dalle regole dell'ordine**: giudizi o voti, comportamento,
   credito solo dove c'è, IRC o attività alternativa su nota separata.
2. Per la primaria accanto al giudizio compaiono, se la scuola lo sceglie, i **descrittori** del
   giudizio (testi della scuola, con il valore iniziale preso dall'OM 3/2025, da verificare in ORD-30).
3. Il **giudizio globale** (testo) si scrive allo scrutinio e si stampa, dove la scuola lo usa.
4. **Firma** del dirigente come oggi; consegna in registro e su carta con ricevuta (forme ibride).
