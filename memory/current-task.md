# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-11-07

## Dove siamo

Registro core completo nell'API e nella webapp (registro di classe, voti, presenze, agenda,
comunicazioni, colloqui, orario, scrutini, PEI/PDP/PFI, famiglie, moduli, uscite, segreteria alunni,
organi e delibere, protocollo con PEC finta, albo e trasparenza, pagoPA con driver finto, libri,
competenze, notifiche). Personale: sportello, assenze, supplenze dell'ultimo minuto (ore liberate
dalle classi fuori, evento `work_placement`, motivi nel cruscotto), organigramma dell'anno (ORG-1), budget del MOF con la contrattazione (COMP-1, `/segreteria/mof`), nomine del DS accettate dal personale, rendiconto e liquidazione (COMP-2 e COMP-3, `/segreteria/nomine`), fascicolo del personale (PERS-8).
SPID/CIE: lato OIDC provato con un provider finto; SAML e adesione da fare (AUTH-1, AUTH-4).

Stile della web (scelte dell'umano 26-27/10): istituzionale e curato sullo stile di Linear,
Titillium Web, colori del Ministero (`#0066CC`, `#003366`), icone Phosphor, controlli dei form nostri
su React Aria in tutte le schermate (`apps/web/src/components/fields.tsx`; negli e2e `pick`,
`fillDate`, `fillTime` di `apps/web/e2e/fixtures.ts`). Dettagli: `docs/ui-design.md`.

Migrazioni fino a 0140. `pnpm check` verde il 7/11 con il database attivo: 1052 test (dominio 431,
db 115, api 497, web 9), 51 saltati come specifiche (`// TASK <ID>`). E2e della webapp: 36/36 il
27/10 **prima** di ORG-1; dopo ORG-1 non rilanciati (disco quasi pieno), e la pagina
`/organigramma` non ha ancora un e2e. Il commit rilancia `pnpm check` da solo.

## Prossima azione

0. **Generatore dell'orario** (richiesta dell'umano del 4/11, `docs/plans/2026-11-04-generatore-orario.md`):
   motore (ORA-1), dati (ORA-2), bozze dal worker (ORA-3), schermata e pubblicazione
   (`/segreteria/orario/generatore`, prima parte di ORA-4) fatti. Restano in ORA-4 ritocchi a mano,
   ore bloccate e bozze ferme; poi ORA-5 e ORA-6. In sviluppo serve il worker acceso
   (`docs/development.md`). E2e nuovo in `admin.e2e.ts` da lanciare con gli altri. SUB-1 e SUB-4 fatte il 7/11 (anticipi ed entrate/uscite in SUB-6, da confermare con un DS); prove: PRV-1 (allegato alla verifica) e PRV-2 (voti da «Correggi», scelta dell'umano); sottomodulo
   `tools/verifiche` aggiornato a ab83a76 il 7/11.

1. **Rilanciare gli e2e** della webapp (`docs/development.md` › e2e, porte libere 3200/3201; copia
   di prova `../registro-merge` sul branch `integrate`, `git merge --ff-only main`, `pnpm build`)
   e aggiungere un e2e per `/organigramma` (axe compreso).
2. **UI-2** (facile, richiesta dell'umano del 27/10): il selettore accanto al nome della classe è
   fatto e provato a mano in sviluppo il 28/10 (`apps/web/src/components/class-switcher.tsx`); manca l'e2e con una seconda classe nella
   scuola di prova (dettagli nella scheda).
3. **Supplenze** (confronto con `teachers-table` del 28/10 fatto): il 29/10 fatte SUB-3 (ore
   coperte con «Togli», contese, nessuno in cima), SUB-2 (foglio firme e copia) e SUB-5 (sostegno;
   punti «Da verificare» con un DS in `docs/decisions.md`); restano SUB-1 (avviso con presa
   visione) e SUB-4. L'e2e `admin.e2e.ts` delle supplenze è cambiato (clic sul nome e conferma) e va
   rilanciato con gli altri.
4. **Priorità dell'umano: la segreteria digitale**, fase 9
   (`docs/plans/2026-10-27-segreteria-digitale.md`): COMP-1, 2 e 3 fatte il 3-4/11 (COMP-4, ore precompilate,
   è media); PERS-8 fatta il 4/11 (fascicolo, `/segreteria/personale/[id]`): ora PERS-9, 11, 12, 14;
   ORG-2 (organigramma pubblico). Libri di testo: TXT-1…4. Una migrazione per volta.
5. Poi, dall'indice `docs/gaps.md`: medie OPS-1, STAT-1, MOB-1, CLI-1, PUB-1, TS-1; le difficili
   con le specifiche già scritte.

## Da seguire sempre: lo strumento delle supplenze della scuola

L'umano chiede di tenere d'occhio `teachers-table` (nella cartella Sites dell'umano, fuori dal
repository: strumento della referente delle supplenze del Buontalenti, JS senza framework). A ogni
sessione: `git -C ~/Sites/teachers-table log --oneline 0cf25d4..HEAD` (ultimo commit esaminato:
**0cf25d4** del 3/11); per ogni novità sulle supplenze aggiornare le schede `SUB-*` o il cruscotto
(`packages/domain/src/cover.ts`, `apps/api/src/cover/cover.service.ts`), poi aggiornare qui l'hash.
Solo lettura: non si modifica e non si copiano mai i suoi dati (orario vero, cifrato, fuori da git).

## In attesa dall'umano

- Spazio su disco: risolto il 28/10 (38 GB liberi). Il disco virtuale di Docker pesava 147 GB;
  l'umano ha lanciato `docker image prune -a`. Se torna a riempirsi: `docker system df`.
- Un DSGA che rilegga i flussi della segreteria digitale (ADM-1); credenziali e contatti per capire
  cosa offrono davvero SIDI, NoiPA e PDND (INT-1).
- Via libera per iam-proxy-italia (disco + `/etc/hosts`) per SPID e CIE dal vivo; nome del progetto;
  repository remoto; contatti per sicurezza e codice di condotta.
- Repository remoto: GitHub privato (scelta del 30/10); l'umano crea la repo, poi `git remote add
  origin` e il primo push con la sua conferma. `gh` non è installato; la storia è pulita (controllata
  il 30/10: nessun `.env`, chiave o token).
- Sottomoduli (scelta del 30/10): `tools/verifiche` aggiunto; `teachers-table` entra come
  sottomodulo quando l'umano gli crea un repository su GitHub.
- Scelte: partner pagoPA (PAG-1), SMTP nell'UE (NOT-2), quota TRIP-3; licenza del logo CIE
  (`docs/decisions.md`); ordine dei candidati nelle supplenze e uso del sostegno da confermare
  con un DS.
- Far verificare le voci «Da verificare» di `docs/decisions.md` e «Da decidere» di `docs/security.md`.

Si lavora **in dev, senza build** (richiesta dell'umano del 28/10): API `nest start --watch` sulla
3101 (variabili da `.env`), web `next dev` sulla 3100. Il 28/10 liberati 38 GB (worktree vecchi,
cache `.turbo` e `.next`, la copia di prova di OpenCode); nei dati di sviluppo c'è una 5ª A di prova. Account: `docente|segreteria|preside+1yv581@example.test`, password
`password-di-sviluppo`.
