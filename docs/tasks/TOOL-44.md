# TOOL-44 — «Supplenze»: «Copia» e «Chi è disponibile, ora per ora» completi

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: entrambi (prima il cruscotto del registro, poi lo strumento)
- Livello: media
- Chi: —
- File: `apps/supplenze/src/day.ts` (`dayText`: i primi 3 candidati, riga 145; `freeByHour`, riga 258),
  `apps/supplenze/src/app/dashboard.tsx` (`FreeByHour`, riga 730), il cruscotto del registro
  `apps/web/src/app/(app)/segreteria/supplenze/page.tsx` (`copySheet`)
- Esempio: nel vecchio strumento, teachers-table: src/app.js (`testoCoperture`, `copia` con il ripiego
  `execCommand`, la sezione `quadro` di `vistaGiorno`), solo il codice
- Controllo: test del dominio `packages/domain/src/cover-day.test.ts` (testo e disponibilità spostati lì), test di
  `apps/supplenze` sul testo e sulle disponibilità (classe fuori, compresenza, plesso), test
  della web, e2e dello strumento collegato `apps/supplenze/e2e/connected.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. **Prima dentro il registro** (decisione 2026-11-21): oggi
«Chi è disponibile, ora per ora» (`freeByHour`) e il testo del giorno (`dayText`) stanno nello strumento; vanno
nel dominio, accanto a `coverDay()` in `packages/domain/src/cover-day.ts`, e il cruscotto del registro li mostra
con i dati del registro (un solo motore, TOOL-12); lo strumento li prende da lì.

Fatto quando:

1. **Copia** del giorno come testo, prima nel cruscotto del registro e poi nello strumento, da una funzione del
   dominio: gli assenti con le ore, le classi fuori, per
   ogni ora i candidati in gruppi (non solo i primi 3), le anticipazioni proposte; se la copia negli appunti non
   riesce, il testo resta selezionato da copiare a mano (o il ripiego `execCommand`), invece di un errore.
2. **Chi è disponibile, ora per ora**: oltre alle disponibilità dichiarate, chi è libero perché la sua classe è
   fuori, chi è in compresenza (TOOL-39), meno gli assenti e chi ha già una supplenza; **filtrato per il plesso
   scelto**.
3. La stessa sezione c'è nel cruscotto del registro (prima) e nello strumento, da solo e collegato, dalla
   stessa funzione del dominio.
