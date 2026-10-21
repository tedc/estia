# AUTH-7 — Nomina del dirigente senza un dirigente uscente

- Priorità: P2
- Area: Accesso
- Livello: umano
- Chi: — (serve l'umano: chi amministra la piattaforma e con quali garanzie)
- File: `apps/api/src/people/people.service.ts` (`handOverPrincipal`)
- Esempio: `apps/api/src/people/grant-roles.e2e.test.ts` (passaggio di consegne)
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` su chi nomina il dirigente quando quello uscente
  non può farlo (reggenza improvvisa, prima attivazione della scuola), e un test e2e del percorso

Il passaggio di consegne (`POST /school/principal-handover`) lo fa il dirigente uscente. Se manca
(malattia, decadenza, prima attivazione) serve un'amministrazione della piattaforma, che oggi non
esiste: il primo dirigente nasce con la scuola, scritto a mano nel database. Decidere chi è, come si
autentica e come resta tracciata ogni sua azione prima di scrivere codice.
