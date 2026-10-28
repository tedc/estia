# SUB-2 — Il foglio delle supplenze del giorno: copia e stampa

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: la stampa dell'elenco di evacuazione `apps/web/src/app/(app)/classi/[id]/evacuazione/page.tsx`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck`, poi `pnpm check`
- Fatto quando: un pulsante «Copia» mette negli appunti il testo del giorno (per ogni ora: classe,
  supplente, ore ancora scoperte; classi fuori), e «Stampa» produce il foglio da appendere in sala
  docenti; solo nomi, ore e classi, mai il motivo dell'assenza (dato sanitario)
