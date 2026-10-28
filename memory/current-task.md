# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-10-27

## Dove siamo

Registro core completo nell'API e nella webapp (registro di classe, voti, presenze, agenda,
comunicazioni, colloqui, orario, scrutini, PEI/PDP/PFI, famiglie, moduli, uscite, segreteria alunni,
organi e delibere, protocollo con PEC finta, albo e trasparenza, pagoPA con driver finto, libri,
competenze, notifiche). Personale: sportello, assenze, supplenze dell'ultimo minuto (ore liberate
dalle classi fuori, evento `work_placement`, motivi nel cruscotto), organigramma dell'anno (ORG-1).
SPID/CIE: lato OIDC provato con un provider finto; SAML e adesione da fare (AUTH-1, AUTH-4).

Stile della web (scelte dell'umano 26-27/10): istituzionale e curato sullo stile di Linear,
Titillium Web, colori del Ministero (`#0066CC`, `#003366`), icone Phosphor, controlli dei form nostri
su React Aria in tutte le schermate (`apps/web/src/components/fields.tsx`; negli e2e `pick`,
`fillDate`, `fillTime` di `apps/web/e2e/fixtures.ts`). Dettagli: `docs/ui-design.md`.

Migrazioni fino a 0124. `pnpm check` verde il 27/10 con il database attivo: 980 test (dominio 396,
db 109, api 469, web 6), 51 saltati come specifiche (`// TASK <ID>`). E2e della webapp: 36/36 il
27/10 **prima** di ORG-1; dopo ORG-1 non rilanciati (disco quasi pieno), e la pagina
`/organigramma` non ha ancora un e2e. Il commit rilancia `pnpm check` da solo.

## Prossima azione

1. **Rilanciare gli e2e** della webapp (`docs/development.md` › e2e, porte libere 3200/3201; copia
   di prova `../registro-merge` sul branch `integrate`, `git merge --ff-only main`, `pnpm build`)
   e aggiungere un e2e per `/organigramma` (axe compreso).
2. **UI-2** (facile, richiesta dell'umano del 27/10): il selettore accanto al nome della classe è
   fatto e provato a mano in sviluppo il 28/10 (`apps/web/src/components/class-switcher.tsx`); manca l'e2e con una seconda classe nella
   scuola di prova (dettagli nella scheda).
3. **`~/Sites/teachers-table`** (fuori dal repository): probabilmente il progetto sulle supplenze che
   l'umano chiamava «teachers tabla»; leggerlo in sola lettura e confrontarlo con il cruscotto delle
   supplenze.
4. **Priorità dell'umano: la segreteria digitale**, fase 9
   (`docs/plans/2026-10-27-segreteria-digitale.md`): COMP-1 (budget del MOF) e COMP-2 (nomine del DS
   accettate dal docente nel registro), poi COMP-3; PERS-8 (fascicolo) sblocca PERS-9, 11, 12, 14;
   ORG-2 (organigramma pubblico). Libri di testo: TXT-1…4. Una migrazione per volta.
5. Poi, dall'indice `docs/gaps.md`: medie OPS-1, STAT-1, MOB-1, CLI-1, PUB-1, TS-1; le difficili
   con le specifiche già scritte.

## In attesa dall'umano

- **Spazio su disco**: il 27/10 è sceso fino a 166 MB, Docker ha smesso di rispondere ai comandi
  (Postgres sulla 5433 rispondeva). Da liberare (con conferma): `.claude/worktrees` (~4,6 GB),
  cache `.turbo` di `registro` (**19 GB**) e `apps/web/.next` di
  `registro` e `../registro-merge` (~5 GB). Il disco virtuale di Docker pesa 147 GB: l'umano ha
  lanciato `docker image prune -a` il 27/10 (lento, Docker poco reattivo).
- Un DSGA che rilegga i flussi della segreteria digitale (ADM-1); credenziali e contatti per capire
  cosa offrono davvero SIDI, NoiPA e PDND (INT-1).
- Via libera per iam-proxy-italia (disco + `/etc/hosts`) per SPID e CIE dal vivo; nome del progetto;
  repository remoto; contatti per sicurezza e codice di condotta.
- Scelte: partner pagoPA (PAG-1), SMTP nell'UE (NOT-2), quota TRIP-3; licenza del logo CIE
  (`docs/decisions.md`); ordine dei candidati nelle supplenze da confermare con un DS.
- Far verificare le voci «Da verificare» di `docs/decisions.md` e «Da decidere» di `docs/security.md`.

Si lavora **in dev, senza build** (richiesta dell'umano del 28/10): API `nest start --watch` sulla
3101 (variabili da `.env`), web `next dev` sulla 3100. Il 28/10 liberati 38 GB (worktree vecchi,
cache `.turbo` e `.next`, la copia di prova di OpenCode); nei dati di sviluppo c'è una 5ª A di prova.
Rifiniture in coda: agenda della classe (griglia tagliata a destra, avviso «si può» senza colore). Account: `docente|segreteria|preside+1yv581@example.test`, password
`password-di-sviluppo`.
