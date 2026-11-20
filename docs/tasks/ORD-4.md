# ORD-4 — Il nome della classe e l'import secondo l'ordine

- Priorità: P1
- Area: Struttura › Classi
- Livello: media
- Chi: —
- File: il nome scritto come «4ª B» in `apps/api/src/structure/structure.service.ts`,
  `apps/api/src/scrutiny/outcomes.service.ts`, `apps/api/src/documents/documents.service.ts`; l'import CSV
  in `packages/domain/src/secretariat.ts` (la lettura della classe accetta solo 1–5 e una lettera); la
  pagina `apps/web/src/app/(app)/segreteria/importa/page.tsx`
- Esempio: le funzioni pure con test in `packages/domain/src/secretariat.test.ts`
- Controllo: test di dominio per ogni ordine, e2e dell'import, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. L'infanzia non dice «1ª A» ma «Sezione A» o
«Sezione Girasoli». In un comprensivo «1ª A primaria» va distinta da «1ª A secondaria». Dopo ORD-2.

Fatto quando:

1. Una **funzione di dominio** dà il nome della classe da ordine, anno e sezione, e tutti i punti che
   oggi scrivono a mano il nome la usano.
2. Il **formato del nome** per ordine è un parametro della scuola (ORD-3), con un valore iniziale per
   ordine (infanzia: «Sezione A»; CPIA: «1° periodo A»).
3. Se la scuola ha **più ordini**, il nome mostra anche l'ordine dove serve a non confondere (elenchi,
   ricerca, stampe); con un ordine solo no.
4. **L'import CSV** accetta una colonna facoltativa per l'ordine e legge «Sezione A», «3A media»,
   «1° periodo». Le righe che non capisce sono segnalate, non scartate in silenzio.
