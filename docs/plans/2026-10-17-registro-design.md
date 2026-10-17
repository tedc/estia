# Progetto iniziale del registro (17/10/2026)

Riassunto delle decisioni prese con l'umano in sessione. Il dettaglio vivo sta nei documenti
citati; questo file fotografa il punto di partenza.

## Obiettivo

Registro elettronico open source per le scuole italiane che occupi lo spazio lasciato libero sia
dai registri commerciali (chiusi, pensati per la segreteria) sia da quelli open source (senza
un servizio certificato dietro): registro completo, integrazioni (Classroom, Teams, LTI), API
pubbliche, agenti AI nel rispetto della normativa, e strumenti per docenti e studenti per creare
lezioni, prove e documenti (PEI, PDP, verbali, crediti), generalizzando l'esperienza di arthistory.

## Analisi di partenza

- giua@school: Symfony 6.4/PHP 8.2, circa 93 mila righe ordinate, 100 file di test e 66 scenari
  Behat, attivo, AGPL; un solo manutentore. Riferimento per le regole di dominio.
- LAMPSchool: circa 150 mila righe procedurali, circa 2.600 query concatenate senza prepared
  statement, login MD5, 2 test. Scartato.
- storytold/artcraft e storytold/photocraft: modello per l'organizzazione delle istruzioni agli
  agenti, con un difetto (standard e diario fuori dal repository) che qui evitiamo.

## Decisioni

Primo modulo il registro core; prima utenza le superiori; Docker su Coolify in UE; TypeScript
con NestJS, Next.js PWA, Drizzle e RLS. Motivi e alternative: `docs/decisions.md`. Fasi:
`docs/roadmap.md`. Architettura: `docs/architecture.md`.
