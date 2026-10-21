# WEBT-1 — Test end-to-end della webapp in CI

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/web/package.json`, `.github/workflows/ci.yml`
- Esempio: la prova manuale con Playwright descritta in `docs/devlog.md` (20/10)
- Controllo: il nuovo script di test della webapp, poi `pnpm check`
- Fatto quando: un test Playwright prova accesso, firma e voto contro l'API con il database di test,
  e gira nella CI



Ogni scheda è una o più pagine in `apps/web/src/app`, che legge e scrive solo dall'API e valida
le risposte con `@registro/contracts` (regole in `apps/web/AGENTS.md`, colori e componenti in
`docs/ui-design.md`). Il menu viene da `GET /me/permissions`. Una scheda per gruppo di moduli:
se è grande, prima spezzala qui in una scheda per pagina.

> **Dal 21/10 la webapp esiste** (`apps/web/AGENTS.md`): cruscotto, registro di classe, voti, agenda, comunicazioni, colloqui, orario, scrutini, PEI/PDP, segreteria di base, famiglie e studenti. Le schede WEB qui sotto valgono per le parti ancora mancanti: prima di cominciarne una, guarda cosa c'è già. I compiti più piccoli sono in «Schermate da fare (webapp)».
