# packages/tool-kit (L1)

Quello che ogni strumento (`apps/verifica`, `apps/supplenze`, `apps/orario`) ha uguale: il
collegamento al registro, i tre modi di salvare, la cornice, le pagine d'aiuto e di privacy.
Gira nel browser: usa `ui`, `client` e `contracts`, mai `db` o `domain` (`pnpm layers`).

| File                          | Che cosa                                                                                   |
|-------------------------------|--------------------------------------------------------------------------------------------|
| `src/config.ts`               | `parseToolConfig`: registro, client id Google, percorso di pubblicazione (alla build)      |
| `src/pkce.ts`                 | verificatore, `state` e sfida S256 con WebCrypto                                           |
| `src/register-link.ts`        | `startConnect`, `finishConnect`, `disconnect`, `registerClient`, `sessionClient`           |
| `src/safe-return.ts`          | `safeReturnPath`: si torna solo a una pagina dello strumento                               |
| `src/document.ts`             | file `estia-tool` con `tool` e `version`, migrazioni, copia nel browser                    |
| `src/google-drive.ts`         | «Entra con Google» (`drive.file`), salva (mai sopra un cambio altrui), elenca, apre         |
| `src/frame.css`               | la disposizione della cornice e la stampa; i colori sono del tema dello strumento          |
| `src/react/workspace.tsx`     | `ToolWorkspace`: il lavoro al centro, salvataggio e registro di lato, avviso all'uscita    |
| `src/react/save-panel.tsx`    | browser, file, Drive; «Modifiche non salvate su file»                                      |
| `src/react/drive-conflict.tsx`| il dialogo del Drive cambiato o sparito: riapri o salva come file nuovo (TOOL-17)          |
| `src/react/register-panel.tsx`| «Collega il registro», «Collegato come …», «Scollega»                                      |
| `src/react/connected-page.tsx`| la pagina `/collegato/` a cui torna il registro                                            |
| `src/react/pages.tsx`         | `HelpPage`, `PrivacyPage`                                                                  |

## Regole

- **Il token resta nella scheda** (`sessionStorage`), mai in `localStorage` né nei file; i nomi
  che arrivano dal registro restano nella pagina, mai nei file né nella copia del browser.
- **Nessun dato fisso nel codice**: indirizzi del registro, `client_id`, client id Google e
  percorso sono della pubblicazione (`.env.example` di ogni strumento).
- Un file nuovo di uno strumento alza `version` e scrive `migrate`: i file vecchi si aprono.
- Le funzioni non lanciano per un input sbagliato: dicono il motivo in italiano.
- **Il Drive non si sovrascrive mai alla cieca**: il documento ricorda `driveFileId` e
  `driveVersion`; `saveToDrive` legge prima i metadati e, se il file è cambiato altrove o non
  c'è più, lancia `DriveConflictError` senza scrivere. Il pannello offre «Riapri dal Drive» o
  «Salva come file nuovo nel Drive».
- Test: `pnpm --filter @registro/tool-kit test` (PKCE, ritorno sicuro, giro con un `fetch` finto,
  file, configurazione, Drive con un `fetch` finto). Il giro vero è in `apps/orario/e2e/`.
