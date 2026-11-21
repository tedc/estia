# packages/ui (L1)

Controlli e blocchi accessibili (React Aria) che usano la web e gli strumenti. Solo React, React
Aria e le icone: niente regole, niente dati, niente `domain`, `contracts` o app (`pnpm layers`).
Il pacchetto è sorgente (TSX e CSS), compilato da chi lo usa (`transpilePackages` di Next).

| File                     | Che cosa                                                                                         |
|--------------------------|--------------------------------------------------------------------------------------------------|
| `src/fields.tsx`         | `SelectField`, `DateField`, `TimeField`, `Checkbox`: etichetta dentro, mandano una stringa `name` |
| `src/blocks.tsx`         | `PageHead`, `Block`, `Empty`, `ErrorNote`, `Loading`, `Dialog`, `ConfirmDialog`, `Segmented`, …  |
| `src/focus.ts`           | `focusWhenReady`, `useDisclosureFocus`: il focus non cade sul `body` dopo un’azione (WCAG 2.4.3) |
| `src/toast.tsx`          | `ToastProvider`, `useToast()` con `run(azione, 'Fatto')`                                          |
| `src/styles/tokens.css`  | le variabili del tema, con valori neutri: ogni strumento le cambia nel suo `theme.css`           |
| `src/styles/base.css`    | la base minima di uno strumento (la web ha la sua in `apps/web/src/app/globals.css`)             |
| `src/styles/controls.css`| pulsanti `.btn` e controlli `.field`, `.f-*`                                                     |
| `src/styles/blocks.css`  | callout, stato vuoto, dialogo, toast, skeleton, stepper, `.sr-only`                              |

## Regole

- **Lo stile è dell'app**: qui solo variabili del tema, mai colori fissi. La web non cambia
  aspetto; uno strumento prende il suo dal vecchio strumento che sostituisce.
- **L'ordine dei fogli è la cascata**: tema e base dell'app, `controls.css`, `blocks.css`, poi
  le schermate dell'app (`apps/web/src/app/layout.tsx`, `apps/orario/src/app/layout.tsx`).
- Un componente nuovo qui solo se serve a più app; uno del registro (voti, nomi) resta nella web
  (`apps/web/src/components/ui.tsx` aggiunge `Avatar`, `GradeChip`, `Dots`).
- WCAG 2.1 AA: etichetta su ogni campo, gruppi in `<fieldset>` con `<legend>`, focus visibile.
- Test: `pnpm --filter @registro/ui test` (markup e variabili del tema dichiarate).
