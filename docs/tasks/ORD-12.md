# ORD-12 — Esame del primo ciclo: ammissione e voto di ammissione

- Priorità: P1
- Area: Esami › Primo ciclo
- Livello: difficile
- Chi: —
- File: gli esiti in `packages/domain/src/outcomes.ts`, lo scrutinio in `apps/api/src/scrutiny/`, la pagina
  `apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`; il modulo nuovo apps/api/src/exams (nuovo)
- Esempio: l'ammissione all'esame di Stato delle superiori in `packages/domain/src/outcomes.ts`
- Controllo: test di dominio su ogni requisito, test RLS per le tabelle nuove, e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. Nel codice non c'è un modello d'esame. Per la 3ª media
l'ammissione (D.Lgs. 62/2017, art. 6) ha requisiti propri. Dopo ORD-10.

Fatto quando:

1. **I requisiti** si controllano e si mostrano per ogni alunno: validità dell'anno (ORD-6), nessuna
   sanzione che esclude dall'esame, partecipazione alle prove INVALSI di 3ª, comportamento almeno 6.
   Ogni requisito non soddisfatto ha la sua ragione, con un codice stabile.
2. **Ammissione anche con insufficienze**: è la regola, con i requisiti del punto 1; la **non
   ammissione** per mancata acquisizione dei livelli è una delibera motivata del consiglio di classe
   (D.Lgs. 62/2017, art. 6, comma 2; maggioranza da verificare, ORD-30), registrata con motivo.
3. **Il voto di ammissione** in decimi si propone dal percorso del triennio con un criterio della scuola
   (valore iniziale: media dei tre anni) e si delibera allo scrutinio.
4. **La partecipazione INVALSI** si segna in registro (presente, assente, recupero), senza importare
   risultati individuali.
5. Tutto anche su carta, con `paperRecordColumns()` e il foglio stampabile; una delibera sbagliata si
   annulla con motivo, mai cancellata.

I candidati privatisti sono una scheda a parte: ORD-32.
