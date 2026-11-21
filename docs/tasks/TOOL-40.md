# TOOL-40 — Supplenze: i candidati come nel vecchio strumento (compresenze, chi è già in classe, chi è in servizio)

- Priorità: P1
- Area: Strumenti separati › Supplenze (motore del dominio, quindi anche il cruscotto del registro)
- Livello: difficile
- Chi: —
- File: `packages/domain/src/cover-day.ts` (`teacherHourState`: ogni lezione non di sostegno è «occupato»; riga
  338: con un compresente l'ora sparisce), `packages/domain/src/cover.ts` (`CoverOptions`, riga 250; motivi
  `extra_hour`, `campus_change`, criterio `same_campus`), `apps/api/src/cover/cover.service.ts`,
  `apps/api/src/school-settings/criteria.ts`, `apps/supplenze/src/app/dashboard.tsx` (`UncoveredRow`),
  `apps/supplenze/src/day.ts` (`signatureRows`), il cruscotto `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: nel vecchio strumento, teachers-table: src/model.js (`oreDaCoprire` con `stessaClasse`, `PRIORITA`,
  `disponibili`) e src/app.js (`gruppi`, `elencoCandidati`), solo il codice
- Controllo: test di `packages/domain/src/cover-day.test.ts` e di `packages/domain/src/cover.test.ts`, le suite e2e
  delle supplenze in `apps/api/src/cover/`, e2e `apps/supplenze/e2e/alone.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Va dopo TOOL-39 per lo strumento; nel registro le compresenze
ci sono già. Si fa meglio dopo TOOL-12 (un solo giro dei passi), o insieme. Ogni comportamento nuovo è una
**scelta della scuola** con il valore iniziale di oggi (AGENTS.md › Convenzioni), non una regola fissa.

Fatto quando:

1. **Chi è già in classe**: oggi l'ora con un compresente presente sparisce (decisione 2026-10-21, voluta), e
   nessuno la firma. La scuola sceglie: toglierla come oggi, oppure mostrarla con il compresente assegnato con un
   tocco e scritto sul foglio firme (priorità 1 del vecchio).
2. **Compresenti in altre classi** proposti come candidati (gruppo a sé, chiuso in un riepilogo come nel
   vecchio), con un motivo nuovo aggiunto in fondo ai motivi.
3. **Solo chi è in servizio in quell'ora**: un'opzione della scuola spegne i candidati con ora eccedente
   (`extra_hour`), come il vecchio che proponeva solo chi aveva l'ora a disposizione.
4. **Trasferimento**: un'ora segnata come trasferimento (dal PDF o dalla griglia, TOOL-36 e TOOL-37) non si
   propone mai; resta il criterio `same_campus` per le lezioni vicine in un altro plesso.
5. **Candidati in gruppi** con il titolo (a disposizione, recupero, compresenza, ora eccedente…), nello
   strumento e nel registro, invece di una lista unica.
6. **Ore del sostegno assente**: oggi sono da coprire anche con il curricolare in classe (decisione 2026-10-29,
   punto 3, «da verificare» (c)); il vecchio non le mostrava. Diventa una scelta della scuola con il valore di
   oggi, e il punto (c) resta da verificare con un DS.
