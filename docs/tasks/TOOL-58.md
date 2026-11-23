# TOOL-58 — Due schede sullo stesso lavoro: la copia del browser ascolta l’evento `storage`

- Priorità: P2
- Area: Strumenti separati › tool-kit
- Modo: entrambi
- Livello: media
- Chi: —
- File: `packages/tool-kit/src/react/use-tool-document.ts`, `packages/tool-kit/src/document.ts`; i test di `packages/tool-kit`
- Esempio: `useToolDocument` e `loadFromBrowser`; l’unione per slide di `packages/lesson-deck/src/merge.ts` per «Lezioni»
- Controllo: un test di `packages/tool-kit` con due documenti sulla stessa memoria; `pnpm check`

Con due schede di «Scrivi» (o di «Verifica») sullo stesso lavoro l’ultima che scrive vince nella copia del browser: `ToolWorkspace` non ascolta l’evento `storage`, quindi una scheda non sa che l’altra ha cambiato la copia (trovato nella revisione di LEZ-11, 23/11). Dentro il registro il cassetto non perde niente (ogni «Salva» è una versione e si unisce), ma la copia del browser sì.

Fatto quando:

1. Una scheda che vede la copia cambiata da un’altra lo dice («Questo lavoro è cambiato in un’altra scheda») e lascia scegliere, senza sovrascrivere in silenzio.
2. Per «Lezioni» la scelta può unire per slide con `mergeDecks`.
