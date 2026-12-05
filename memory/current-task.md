# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-12-05 (handoff di Claude Code: SUB-10, Lezioni e cassetto in `main`, minisito
> committato, push su origin)

## Dove siamo

`main` su `origin` (github.com/tedc/estia), autore egrandinetti@gmail.com. Contiene, oltre a quanto
c'era al 22/11:
- **Lezioni e cassetto del docente** (23/11): `packages/lesson-deck`, `apps/lezioni` (LEZ-1..11, 13,
  14, LEZ-7 dentro il registro), cassetto TOOL-48, LEZ-6, TOOL-49; migrazioni 0313-0314.
- **SUB-10** (24/11): quando la classe esce prima per un docente assente, il minorenne esce solo con
  il visto della famiglia all'avviso ancora valido (registro o «visto sul diario»); il docente vede
  chi esce, chi resta e chi non c'è; parametro della scuola (blocca o avvisa); migrazioni 0315-0316.
- **Minisito Jekyll** (lavoro di OpenCode del 22/11, più freccia e testi allineati all'app del 23/11
  da Claude Code). Build `SITE_BUILD_DOCKER=1 pnpm site:build`, anteprima
  `python3 -m http.server 4040 --directory site/_site`. Pubblicazione su Pages: l'umano attiva
  Settings › Pages › Source «GitHub Actions»; poi ogni push su `main` pubblica
  https://tedc.github.io/estia/.

Database di sviluppo migrato fino alla 0316. `pnpm check` verde il 5/12 (con `SITE_BUILD_DOCKER=1`),
dopo aver reso indipendente dalla data `apps/api/src/student-plans/plan-6.e2e.test.ts` (la scadenza
di default del PDP a fine novembre era passata).

Scuola demo nel database di sviluppo (24/11): `docente|preside|segreteria|ferri|galli|custode+2q92dq@example.test`,
password `password-di-sviluppo`; preside e segreteria devono attivare il secondo fattore al primo
accesso. Nuova demo: `pnpm --filter @registro/web demo:school` con API sulla 3101 e web sulla 3100
(`docs/development.md` › Webapp con dati di prova).

## Prossima azione

1. SUB-10, punti aperti (`docs/tasks/SUB-10.md`): e2e Playwright del riquadro, foglio stampabile per i
   collaboratori con chi resta a scuola. Le tre scelte della revisione sono in SUB-11 (umano).
2. EDC-1: minuti di Educazione civica dentro un'ora (mezz'ora di Arte e mezz'ora di Ed. civica),
   scheda in `docs/tasks/EDC-1.md`.
3. Poi ORD/DOC successive (DOC-26, DOC-16, DOC-18) e le P1 dei TOOL dentro il registro (TOOL-12,
   TOOL-40..45, TOOL-50, TOOL-51), dall'indice `docs/gaps.md`.

Nota sui rami: i rami `card/*` e `lane/*` delle vecchie copie di lavoro sono di prima della
riscrittura della storia del 22/11 (hash diversi): `git branch --no-merged main` li mostra tutti, ma
il loro contenuto è già in `main`. Non vanno riuniti; si possono cancellare con la conferma dell'umano.
Copie di sicurezza: `~/registro-backup-2026-11-22.bundle`; stash «wip-before-ff-sub10-24-11»,
«site-wip-before-ff-lezioni-23-11», «opencode-wip-before-ff-21-11» (il loro contenuto è committato).

## In attesa dall'umano

- SUB-11: le tre scelte sulle uscite dei minorenni lasciate aperte dalla revisione di SUB-10.
- LEZ-42 (risposta della pausa nel messaggio allo schermo dell'aula) e le altre LEZ umano (23, 25, 26, 28-32).
- TOOL-8: aggiornamento di Next 16.4.2 (l'avviso di sicurezza ferma la prima `next dev`/`next build`:
  si rilancia lo stesso comando, non si aggiorna senza l'umano).
- TOOL-52, TOOL-54; SEC-24, SEC-25; scala del tabellone (A11Y-9); indirizzo AgID (A11Y-21).
- Minisito: revisione visiva, scelta del segno, attivazione di Pages; la frase «Il repository non è
  ancora pubblicamente disponibile» va cambiata se il repository è pubblico.
- GitHub: link nella barra «About» e Pages si impostano a mano (o `brew install gh && gh auth login`).
- Push dei due commit PRV-2 di `tools/verifiche` verso il suo repository.
- Variabili Coolify prima del deploy (VIRUS_SCANNER, PEC_DRIVER, AUTH_SECRET, PUBLIC_API_URL,
  WEB_ORIGIN https).
- Un DSGA che rilegga i flussi della segreteria (ADM-1); contatti per SIDI, NoiPA, PDND (INT-1);
  via libera per iam-proxy-italia (SPID e CIE dal vivo); partner pagoPA (PAG-1), SMTP nell'UE
  (NOT-2); voci «Da verificare» di `docs/decisions.md` e «Da decidere» di `docs/security.md`.

## Da seguire sempre: lo strumento delle supplenze della scuola

`teachers-table` (cartella Sites dell'umano, fuori dal repository): a ogni sessione
`git -C ~/Sites/teachers-table log --oneline 0cf25d4..HEAD` (ultimo commit esaminato **0cf25d4**;
nessuna novità il 5/12). Novità sulle supplenze → schede `SUB-*` o il cruscotto. Solo lettura, mai
copiarne i dati.
