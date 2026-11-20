# apps/api (L2)

NestJS 12 su Fastify. L'unica porta d'accesso ai dati per tutti i client.

- Un modulo per area in `src/<area>/`, registrato in `src/app.module.ts`.
- Controller sottili: `ZodValidationPipe` per validare, `openApiSchema()` per documentare,
  un caso d'uso per lavorare, un contratto di `packages/contracts` come risposta.
- Ogni rotta con dati di una scuola usa `@UseGuards(SchoolContextGuard)` e
  `@CurrentSchool()`; controlla i **ruoli effettivi**, non i ruoli (`docs/auth.md`).
- Il login usa solo la connessione `registro_auth` (`src/auth/`); mai per i dati scolastici.
- Dati di una scuola solo dentro `withTenant()`; scrittura e riga di `audit_log` nella stessa
  transazione.
- Dipendenze non-classe iniettate con i simboli di `src/common/tokens.ts`.
- Niente `import type` per le classi iniettate nel costruttore: Nest ha bisogno dei metadati.
- I test girano con SWC (`vitest.config.mts`): esbuild non emette i metadati dei decorator.
- Un PDF nuovo si scrive con `TaggedPdf` (`src/common/pdf.ts`): taggato PDF/UA, titolo, lingua,
  Noto Sans incorporato; ogni segno è un elemento dell'albero o un artefatto. Il suo test passa da
  `expectAccessiblePdf()` (`test/pdf-ua.ts`).

Avvio: `pnpm --filter @registro/api dev`. Ricetta: `docs/contributing.md` › Aggiungere un endpoint.
