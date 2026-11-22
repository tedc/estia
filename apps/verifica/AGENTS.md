# apps/verifica (L2): lo strumento «Verifica»

Il compositore e correttore delle verifiche (scheda TOOL-4), un sito statico che funziona da solo
e si collega al registro. Aspetto e gesti del compositore `~/Sites/verifiche` (foglio al centro
come sarà stampato, pannello dell'esercizio, intestazione scritta sul foglio, foglio leggibile
per DSA) come riferimento visivo: il codice è nuovo. Le regole della prova stanno in
`packages/test-paper`, mai qui.

| Percorso                            | Che cosa                                                                                   |
|-------------------------------------|--------------------------------------------------------------------------------------------|
| `src/tool.ts`                       | nome, permessi (`TOOL_SCOPES.assessment`), configurazione della build                      |
| `src/work.ts`                       | il file `estia-tool` versione 3 (prova, griglia, scala, elaborati, `drawer` di TOOL-48), migrazioni dalla 1 e dalla 2 |
| `src/scoring.ts`                    | ogni elaborato con punti e voto proposto                                                   |
| `src/register-gateway.ts`           | il registro da fuori (`/client/…`, proposte) e da dentro (sessione, voti)                  |
| `src/app/workspace.tsx`             | «Componi» (foglio e pannello, fila, semplificata, soluzioni, stampa) e «Correggi»          |
| `src/app/home.tsx`                  | la pagina: da solo (browser, file, Drive) o dentro il registro, se una sessione risponde   |
| `src/app/inside.tsx`                | dentro il registro (TOOL-49): elenco del cassetto, «Salva» e ⌘S, conflitto, modelli, prova della verifica |
| `src/drawer.ts`                     | il cassetto del docente (TOOL-48) con la sessione: elenco, versioni, duplica, ritiro, filtri |
| `src/components/paper-list.tsx`     | «Le tue prove»: ricerca, cartelle, classi, Nuova, da un modello, Apri, Duplica, Ritira     |
| `src/components/drawer-panel.tsx`   | il lato dentro il registro: Salva, Scarica, cartella, classe, modello; dialogo del conflitto |
| `src/components/sheet.tsx`          | il foglio: intestazione modificabile, esercizi, soluzioni, tabella punti-voto              |
| `src/components/exercise-panel.tsx` | il pannello dell'esercizio scelto, per ogni tipo                                           |
| `src/components/formula-editor.tsx` | l'editor visuale delle formule (bottoni, anteprima, errore)                                |
| `src/components/correct-view.tsx`   | griglia dai punti al voto, elaborati, risposte e punti                                     |
| `src/components/send-panel.tsx`     | «Manda al registro»: verifica dell'agenda, abbinamento a mano, invio                       |
| `src/app/verifica.css`              | l'aspetto del compositore e la stampa (solo il foglio)                                     |
| `e2e/`                              | da solo, collegato e dentro il registro, con registro e cassetto finti (`fake-drawer.ts`) (Playwright, axe) |

## Comandi

```sh
pnpm --filter @registro/verifica dev     # http://localhost:3010
pnpm --filter @registro/verifica build   # sito statico in out/
pnpm --filter @registro/verifica test
pnpm --filter @registro/verifica e2e     # build e sito su :3230, nessun database
```

Pubblicazione come il modello (`apps/orario/AGENTS.md`): indirizzo di ritorno
`https://<sito>/collegato/`. Dentro il registro (TOOL-3) si pubblica con
`NEXT_PUBLIC_REGISTER_SESSION_API_URL` al posto dei tre valori di PRV-2 (`.env.example`).

## Regole

- **Niente nomi nei file**: un elaborato è «Elaborato 3»; i nomi arrivano dal registro solo nel
  pannello «Manda al registro» e restano nella memoria della pagina, mai nel lavoro, nel file o
  nella copia del browser. L'abbinamento elaborato-studente è sempre a mano.
- **Da fuori i voti vanno come proposte** (`grade_proposals.write`): li conferma il docente nel
  registro; i punti solo se il docente li spunta e la scuola li tiene. **Da dentro** il registro il
  docente conferma nel dialogo e i voti si scrivono con `POST /grades`, come se li scrivesse lui.
- **Scelte della scuola**: la scala («+» e «-») arriva dal registro quando è collegato
  (`GET /client/grading`); fasce e linea le sceglie il docente (il registro non ha ancora fasce
  della scuola).
- **Dentro il registro le prove stanno nel cassetto** (TOOL-49): niente Drive e niente «Salva su
  file»; «Salva» fa una versione, una versione più nuova salvata nel frattempo non si sovrascrive
  mai (riapri l'ultima o salva come prova nuova); la copia del browser protegge solo ciò che non è
  ancora salvato; «Scarica» è un'esportazione. Da solo, tutto come prima.
- Il foglio è quello che si stampa: ogni modifica di aspetto va provata anche con la stampa
  (`@media print`), con caratteri e spaziature per DSA.
