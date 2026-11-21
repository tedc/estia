# LEZ-3 — «Lezioni»: i controlli come dati, i preset e le regole del docente

- Priorità: P1
- Area: Strumenti separati › Lezioni (pacchetto L0)
- Modo: entrambi
- Livello: media
- Chi: —
- File: file nuovi src/check.ts e src/presets.ts in packages/lesson-deck (dopo LEZ-1), con i test; il formato
  delle regole in docs/formats/lezioni.md
- Esempio: i controlli di arthistory riassunti nel piano `docs/plans/2026-11-21-lezioni.md` §4; i criteri della
  scuola come dati in `apps/api/src/school-settings/criteria.ts`
- Controllo: test del pacchetto (una presentazione inventata per ogni controllo, con e senza l'errore; il
  docente abbassa un avviso ma non lo alza oltre la scuola), `pnpm check`

I controlli di arthistory sono fissi nel codice e pensati per un docente. Nel registro sono dati (AGENTS.md §7,
niente scelte della scuola fisse nel codice) e sono **consigli**: non bloccano mai il salvataggio né la lezione.

Fatto quando:

1. `checkDeck(deck, rules)` restituisce `{code, severity, slideId, field, message}` con `severity`
   `advice` o `needed_to_publish`; solo la base legale delle immagini e la validità del file servono per
   pubblicare. I codici sono stabili.
2. **Regole come dati**: sezioni e ordine (conteggi minimi e massimi per fase), mosse (nome, suggerimento,
   passiva o attiva), misure per `kind` (slide e minuti), limiti di testo e punti chiave, narrazione minima e
   parole al minuto, la serie più lunga di mosse passive, foto minime per campo della scheda.
3. **Preset** `generic` e `storia-arte`, con i modelli di scheda «Scheda» e «Opera». `storia-arte` esce senza
   luoghi (niente Firenze), senza libro adottato e senza materie di un indirizzo.
4. **Tre strati** uniti da `resolveRules(preset, school, teacher)`: il docente può spegnere o abbassare un
   avviso e aggiungere i suoi (luoghi e «prima le opere del territorio», lunghezza della narrazione,
   «incursioni», pagine obbligatorie), mai rendere un controllo più severo di quello della scuola. Lo strato
   della scuola è vuoto finché non c'è LEZ-39; la scelta finale è di LEZ-23 e LEZ-24.
