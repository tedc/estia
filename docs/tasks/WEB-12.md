# WEB-12 — Circolari, protocollo, albo e trasparenza

- Priorità: P1
- Area: Interfaccia web
- Livello: facile
- Chi: —
- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la segreteria scrive una circolare e il DS la firma, si protocolla un documento, si
  pubblica un atto all'albo e la pagina pubblica si legge senza accesso; provato in un browser
