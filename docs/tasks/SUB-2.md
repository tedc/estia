# SUB-2 — Il foglio firme delle supplenze del giorno: stampa e copia

- Priorità: P1
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`
- Esempio: la stampa dell'elenco di evacuazione `apps/web/src/app/(app)/classi/[id]/evacuazione/page.tsx`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck`, poi `pnpm check`
- Fatto quando: «Foglio firme» stampa, con data e plesso in alto, la tabella Assente, Classe, Ora
  (contata dalla prima: 1ª, 2ª…, come in portineria), In sostituzione, Firma, ordinata per assente e
  ora; le ore non assegnate restano con il nome vuoto, da scrivere a mano; «Copia» mette negli
  appunti lo stesso contenuto in testo; solo nomi, ore e classi, mai il motivo dell'assenza (dato
  sanitario)

Come `teachers-table` del 29/10 (il foglio firme della sua pagina), che la scuola usa già.
