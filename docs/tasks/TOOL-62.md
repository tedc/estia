# TOOL-62 — Un elenco del cassetto comune in `packages/ui` per «Verifica» e «Lezioni»

- Priorità: P2
- Area: Strumenti separati › ui
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: `apps/verifica/src/components/paper-list.tsx`, `apps/lezioni/src/components/drawer/deck-list.tsx`, un componente nuovo in `packages/ui/src/`
- Esempio: i due elenchi di oggi: stessi gesti (cerca, Nuova, Apri un file, Apri, Duplica, Ritira col motivo, ritirate), colonne diverse
- Controllo: test di markup in `packages/ui`, gli e2e dei due strumenti (`pnpm --filter @registro/verifica e2e`, `pnpm --filter @registro/lezioni e2e`), `pnpm check`

LEZ-7 chiedeva l’elenco di TOOL-49 in `packages/ui`. All’integrazione (23/11) «Lezioni» ha un elenco suo con gli stessi gesti, per non toccare «Verifica» nello stesso passo. `packages/ui` non conosce il cassetto: il componente riceve le righe e le azioni, ogni strumento dice che cosa mostra.

Fatto quando:

1. Un componente in `packages/ui` usato dai due strumenti; i due elenchi di oggi tolti.
