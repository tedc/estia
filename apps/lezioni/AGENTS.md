# apps/lezioni (L2): lo strumento «Lezioni»

Lo strumento delle lezioni a slide (piano `docs/plans/2026-11-21-lezioni.md`). Per ora contiene solo il
**controllo da riga di comando** dei file di presentazione (LEZ-14), il cancello degli agenti e di chi scrive
una lezione fuori dallo strumento. L'app (Regia, proiezione, editor) arriva con LEZ-7 sul modello di
`apps/orario` (`.opencode/commands/nuovo-strumento.md`); le regole stanno tutte in `packages/lesson-deck`:
qui si legge, si chiama e si stampa.

| Percorso                     | Che cosa                                                                                  |
|------------------------------|-------------------------------------------------------------------------------------------|
| `src/check-deck.ts`          | `checkDeckText` (righe ERRORE e AVVISO con la riga del file), `jsonLines`: niente file    |
| `scripts/check-deck.ts`      | il comando: legge i file (dalla cartella in cui è stato scritto), stampa, codice d'uscita |
| `src/check-deck.test.ts`     | i rilievi, le righe del file, gli errori di sintassi                                      |
| `scripts/check-deck.test.ts` | il comando vero: un file giusto esce con 0, uno rotto con 1 e la riga                     |

## Comandi

```sh
pnpm --filter @registro/lezioni check-deck lezione.json [altra.json …] [--preset storia-arte]
pnpm --filter @registro/lezioni test
```

`check-deck` esce con 0 se non ci sono ERRORE (gli AVVISO sono consigli), con 1 se ce n'è almeno uno (un file
rotto, un'immagine senza base legale o con licenza sconosciuta), con 2 se è chiamato male. I comandi per gli
agenti che lo usano: `.opencode/commands/lezione-scrivi.md` e `.opencode/commands/lezione-valida.md`.

## Regole

- `src/` gira anche nel browser (l'editor userà le stesse righe): niente `node:` lì, solo in `scripts/`.
- Lo strumento usa il registro solo dalla sua API (`pnpm layers`, regole `tools-only-through-api` e
  `tools-stand-apart`).
- Niente nomi di studenti, niente immagini vere nei test: presentazioni inventate (`sampleDeck`).
