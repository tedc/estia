# Integration notes: lane/tool-p0 (TOOL-16, TOOL-17)

This file is for whoever merges the lane: it lists what entered and what to write in the shared
documents (`docs/gaps.md`, `docs/devlog.md`, `memory/current-task.md`), which the lane did not touch.
Delete it after the merge.

## TOOL-16: «Solo le lettere» keeps letters and key on row B and the simplified version

- `packages/test-paper/src/versions.ts`: `versionChoice` returns every option in the teacher's
  order, and the teacher's `correct`, when `lettersOnly` is on (no shuffle on row B, no cut to
  `SIMPLIFIED_OPTIONS`, empty texts stay as letters). As in the old tool (`soloLettere`).
- `apps/verifica/src/components/exercise-panel.tsx`: the «Solo le lettere» checkbox says that row B
  and the simplified version do not change that exercise.
- The sheet (`apps/verifica/src/components/sheet.tsx`) and `countRight` (`correction.ts`) needed no
  change: they read `choice.options` and `choice.correct`, which are now the teacher's.
- Tests (written first, red before the fix): `packages/test-paper/src/test-paper.test.ts`,
  `describe('with «Solo le lettere»')`: the four versions (A, B, A simplified, B simplified) give
  letters `[0,1,2,3]` and key `[2]` with empty option texts; a correction with the board's answer
  takes the points in every version.

## TOOL-17: Drive never writes over a file changed or deleted elsewhere

- `packages/tool-kit/src/google-drive.ts`: `DriveFile.version`; `fields` with `version` in list,
  create, save; `driveFileMetadata` (null when gone or trashed); `saveToDrive` reads the metadata
  before a `PATCH` and throws `DriveConflictError` (`reason: 'changed' | 'gone'`, Italian message)
  without writing when the file is gone, trashed or at another version than the remembered one.
- `packages/tool-kit/src/react/use-tool-document.ts`: `driveVersion` next to `driveFileId`;
  `markSaved(target, { id, version })` and `open(text, { target, drive: { id, version } })`.
- `packages/tool-kit/src/react/drive-conflict.tsx` (new): `DriveConflictDialog`, on the accessible
  `Dialog` of `packages/ui`, `role="alert"` message, «Riapri dal Drive (le modifiche di qui si
  perdono)» (only when changed), «Salva come file nuovo nel Drive», «Annulla».
- `packages/tool-kit/src/react/save-panel.tsx`: opening from Drive reads the metadata first, so the
  version is the one of the content; a refused save opens the dialog; «Salva come file nuovo»
  creates a new file (`POST`), reopening reads file and version again. Same `SavePanel` for
  «Verifica», «Supplenze» and «Orario».
- `packages/tool-kit/AGENTS.md`: the rule and the new file.
- Tests (written first, red before the fix): `packages/tool-kit/src/document.test.ts` with a fake
  Drive (`fetch` fake): normal save reads metadata then `PATCH`es, returns the new version; a
  change elsewhere is refused with `reason: 'changed'` and no write; a gone or trashed file is
  refused with `reason: 'gone'`; `driveFileMetadata`; list `fields` with `version`.
  `packages/tool-kit/src/react/drive-conflict.test.tsx`: dialog markup for both reasons.
- Not done here: the check with a real Google client (stays in TOOL-15). The «Apri da Drive» and
  «Apri un file» over unsaved work still use `window.confirm` (TOOL-13 point 4).

## Checks

- Targeted: `packages/test-paper` 28 tests, `packages/tool-kit` 30, `apps/verifica` 15,
  `apps/supplenze` 16, `apps/orario` 9, typecheck of the tool-kit and of the three tools.
- `TURBO_FORCE=true pnpm check` on test database `registro_test_toolp0` (port 5433): see the
  commit message of the last commit for the result.

## Line for docs/devlog.md

```
- 2026-11-21 · TOOL-16 e TOOL-17 (P0 degli strumenti). «Solo le lettere»: fila B e semplificata tengono lettere e chiave del docente (`versionChoice`), 5 test nuovi in `test-paper`. Drive: `saveToDrive` legge i metadati e non scrive su un file cambiato altrove o sparito (`DriveConflictError`), il documento ricorda `driveVersion`, dialogo «Riapri dal Drive» / «Salva come file nuovo nel Drive» per i tre strumenti; 5 test nuovi nel tool-kit. Resta: prova con un client Google vero (TOOL-15), `window.confirm` dell'apertura (TOOL-13).
```

## Rows of docs/gaps.md to close

- TOOL-16 «Verifica»: con «Solo le lettere» la fila B e la semplificata spostano le lettere: fatto.
- TOOL-17 Drive: non salvare sopra un file cambiato da un'altra parte: fatto (the real-client check
  remains in TOOL-15).
