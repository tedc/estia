# Stile del codice

Biome applica formattazione e lint (`biome.json`): `pnpm format` prima di committare.

## Generale

- TypeScript `strict`, con `noUncheckedIndexedAccess` ed `exactOptionalPropertyTypes`.
- Codice, nomi, commenti e commit in **inglese**; testi dell'interfaccia in **italiano**.
- Due spazi, apici singoli, punto e virgola, righe fino a 100 caratteri.
- Niente `console.*` nel codice applicativo (regola `noConsole`): si usa il logger. Ammesso
  negli script e nei test.
- Niente `any`. Per dati esterni: `unknown` + schema zod.
- I commenti spiegano il **perché** (un vincolo, una norma, un incidente), non il cosa.

## Ordine dentro un file (dall'alto in basso)

Chi apre un file deve vedere subito cosa definisce, poi i dettagli.

1. Import.
2. Costanti.
3. Il tipo o la funzione principale del file.
4. Tipi di supporto, sotto il tipo principale.
5. Per le API: richiesta, poi risposta, poi errore.
6. Nelle classi: costruttore, metodi pubblici, poi metodi privati. Un metodo che ne chiama un
   altro sta **sopra** quello che chiama.

## Nomi

| Cosa                   | Forma                          | Esempio                       |
|------------------------|--------------------------------|-------------------------------|
| File                   | kebab-case                     | `zod-validation.pipe.ts`      |
| Moduli Nest            | `<area>.module.ts`             | `grades.module.ts`            |
| Controller             | `<Area>Controller`             | `GradesController`            |
| Schemi zod             | `<Cosa>Schema`, tipo `<Cosa>`  | `HealthResponseSchema`        |
| Tabelle e colonne      | snake_case plurale / singolare | `audit_log.school_id`         |
| Campi TypeScript       | camelCase                      | `schoolId`                    |
| Id pubblici            | prefisso + `_` + corpo         | `stu_7k2…`                    |

## NestJS

- `useImportType` è spento: Nest legge i tipi dei parametri del costruttore a runtime e
  `import type` li cancellerebbe. Per i tipi usati solo come tipi, `import type` va bene.
- Le dipendenze non-classe si iniettano con un simbolo (`apps/api/src/common/tokens.ts`).
- I controller sono sottili: validano (zod), chiamano un caso d'uso, restituiscono un contratto.

## Import

Ordine: built-in di Node, librerie esterne, pacchetti `@registro/*`, import relativi. Biome li
ordina. Niente percorsi profondi dentro un altro pacchetto: si importa dal suo `index`.
