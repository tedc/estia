# TOOL-60 — Un elemento ritirato in un’altra scheda: «Salva come nuova» anche lì

- Priorità: P2
- Area: Strumenti separati › cassetto del docente
- Modo: dentro il registro
- Livello: facile
- Chi: —
- File: `apps/verifica/src/app/inside.tsx`, `apps/verifica/src/components/drawer-panel.tsx`, `apps/lezioni/src/components/drawer/inside.tsx`, `apps/lezioni/src/drawer/drawer.ts`
- Esempio: il dialogo `VersionConflictDialog` di «Verifica» con «Salva come prova nuova»
- Controllo: un test con il cassetto finto (`apps/verifica/e2e/fake-drawer.ts`, `apps/lezioni/e2e/fake-drawer.ts`) che ritira l’elemento prima del salvataggio; `pnpm check`

Se una prova o una lezione aperta qui viene ritirata in un’altra scheda, «Salva» risponde 422 `drawer_item_withdrawn`: oggi lo strumento lo dice (in «Lezioni» con l’invito a scaricare il file) ma non offre di salvare il lavoro come elemento nuovo (revisione di TOOL-49, 22/11).

Fatto quando:

1. Al 422 `drawer_item_withdrawn` lo strumento offre «Salva come nuova» (la scelta sicura per prima) e «Scarica».
