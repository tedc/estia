# FUP-52 — Libri adottati: tetti per indirizzo, delibera allegata, prezzo, formato, «da acquistare»

- Priorità: P2
- Area: Libri (TXT-1, TXT-4)
- Livello: media
- Chi: —
- File: `apps/api/src/textbooks/textbooks.service.ts`, `packages/domain/src/textbooks.ts`, `packages/contracts/src/textbooks.ts`, `apps/api/src/school-settings/criteria.ts` (`TEXTBOOK_CAPS`), `apps/web/src/app/(app)/libri/page.tsx`
- Esempio: `textbook_cap_motivations` e `costs.csv`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: I tetti di spesa si scelgono per indirizzo, non solo per anno di corso. Una delibera del collegio si allega all'atto e il CSV entra nel verbale senza passaggi a mano. Il prezzo è obbligatorio nell'API quando il libro è obbligatorio. Il formato di un libro si cambia dopo la proposta, finché la delibera non è presa. «Da acquistare» è una voce distinta da «obbligatorio» nel CSV delle adozioni e nell'elenco pubblico.

Aperto da TXT-1 e TXT-4 (8/11).
