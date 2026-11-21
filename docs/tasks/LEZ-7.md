# LEZ-7 — «Lezioni»: l'app dentro il registro, elenco, apri, salva, unisci

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Lezioni (app)
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: un'app nuova apps/lezioni sul modello di `apps/orario` (con AGENTS.md e il link CLAUDE.md), registrata
  in `.dependency-cruiser.cjs`, `docs/architecture.md` e nella mappa di `AGENTS.md`; l'elenco di TOOL-49 in
  `packages/ui`
- Esempio: la ricetta `.opencode/commands/nuovo-strumento.md`; «Verifica» con la sessione
  `apps/verifica/src/register-gateway.ts`; `apps/orario/src/app/workspace.tsx`
- Controllo: e2e con la sessione (elenco, apri l'ultima versione, salva una versione, una versione vecchia che
  si unisce, il dialogo di un conflitto) con `expectAccessible` di `apps/web/e2e/fixtures.ts`, `pnpm build`,
  `pnpm check`

Lo strumento dentro il registro salva nel registro (decisione 2026-11-21): ogni presentazione è un elemento di
genere `lesson_deck` nel cassetto del docente (TOOL-48, decisione «Il cassetto del docente»); niente Drive e niente
importazioni.
Dipende da LEZ-6 e TOOL-49.

Fatto quando:

1. Sito statico Next (`output: 'export'`) con `lang="it"` e il tema suo, che dentro il registro usa la sessione
   e le rotte dell'archivio; il pannello del Drive non si mostra.
2. **Elenco** delle presentazioni del docente (il componente di TOOL-49 con il filtro del genere), nuova,
   duplica, ritira con motivo.
3. **Salvare**: la copia nel browser tiene ogni modifica fra un salvataggio e l'altro; salvare fa una versione;
   «unito con la versione N» quando l'unione riesce; un dialogo campo per campo (mio, l'altro, tutti e due nella
   regia) quando c'è un conflitto.
4. Le pagine Scrivi, Regia, Proiezione e Stampa esistono come scheletri che le schede LEZ-8 … LEZ-13 riempiono.
