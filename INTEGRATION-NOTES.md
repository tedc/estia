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

## Review (adversarial, after the build)

Tried to break both cards. What held, what was fixed, what stays open.

Held:

- `versionChoice`: a probe over 300 seeds, 2 to 6 options, `lettersOnly` on and off, rows A and B,
  normal and simplified: the key is always one printed option whose source is the teacher's right
  one, the correction with that letter takes all the points, and with `lettersOnly` every letter
  stays. Without `lettersOnly` the simplified cut always keeps the right option. True/false, match,
  order and fill do not read `lettersOnly` and are unchanged.
- Corrections saved before the fix: `chosen` holds printed indexes, i.e. the letter circled on the
  sheet, which with `lettersOnly` is the board's letter; they are now scored against the board's key,
  which is the intended fix (they were scored wrong before).
- Drive: the link (`driveFileId` + `driveVersion`) lives only in the page, never in the browser's
  copy, so no stored work carries an id without a version. Opening reads the metadata before the
  content (a change in between gives a refusal, never an overwrite). Two tabs on the same version:
  the second is refused. A rename elsewhere raises the Drive's version, so it is refused as «changed»
  (safe side). On a refusal the work in the page, `unsaved` and the browser copy stay as they were.

Fixed (commits on this branch):

- `fix(test-paper)`: `problemsOf` warned «servono almeno due opzioni» and «la risposta giusta è
  vuota» on a «Solo le lettere» exercise with empty texts, against point 2 of TOOL-16. With
  `lettersOnly` it counts the letters, not the texts. Test: `does not ask for the texts of the letters`.
- `fix(tool-kit)`:
  - the conflict dialog mounted while the panel was still `busy`: all its buttons were disabled, so
    the `Dialog`'s first-focus landed nowhere (focus lost, Esc and Tab not in the dialog). The
    dialog now opens after `withDrive` has finished.
  - the first focused button was «Riapri dal Drive (le modifiche di qui si perdono)»: Enter dropped
    the work. «Salva come file nuovo nel Drive» is now first (test on the order).
  - from «changed» to «gone» (reopened a file deleted meanwhile) the same dialog stayed mounted and
    the focused button vanished: `key={reason}` remounts it, so focus and `role="alert"` restart.
  - without the network `fetch` rejects with the browser's English «Failed to fetch»: every Drive
    request now says «Google Drive non si raggiunge… niente è stato scritto». Tests: offline save
    (only the metadata GET is tried), two tabs on the same version.

Still open (not bugs of these cards):

- Drive v3 has no conditional write: between the metadata read and the `PATCH` another save can slip
  in (a window of one round trip). The old tool had the same window.
- While reopening, the dialog's buttons are disabled (`busy`): if the focused one is disabled the
  browser may move focus to the body until the request ends. `aria-disabled` would keep it; left for
  TOOL-13 with the other dialogs.
- No browser test of the dialog (click-through), as the builder noted.

Extra rows for the devlog line: «revisione: `problemsOf` accetta le lettere vuote; dialogo del
conflitto con il fuoco sul pulsante sicuro e aperto a pannello libero; errore di rete in italiano;
3 test nuovi».
