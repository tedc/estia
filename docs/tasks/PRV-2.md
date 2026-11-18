# PRV-2 — I punteggi di «Correggi» come proposte di voto nel registro

- Priorità: P3
- Area: Registro di classe › Voti, con lo strumento `tools/verifiche`
- Livello: difficile (accesso di un client esterno), poi media (proposte e conferma)
- Chi: —
- File: `apps/api/src/auth/` (accesso del client), un modulo nuovo (per esempio grade-proposals in `apps/api/src/`),
  i voti per verifica di `apps/api/src/register/`; nel compositore `Correggi.tsx` (in
  `tools/verifiche`, che **non si modifica da qui**: la parte del compositore si fa nel suo repository)
- Esempio: i voti per verifica di `apps/api/src/register/` e «l'AI propone, la persona decide» di
  `docs/rules/privacy-ai.md` (qui propone uno strumento, decide il docente)
- Controllo: e2e dell'API sul giro completo (accesso, elenco, proposte, conferma), poi `pnpm check`
- Fatto quando: il docente, da «Correggi», collega il compositore al registro con il suo accesso,
  sceglie la verifica, corregge e manda i voti proposti; nel registro li conferma uno per uno o tutti
  insieme e solo allora diventano voti

Deciso dall'umano il 7/11: **i due strumenti si collegano direttamente** (non con un file), purché
**allo studente e alla famiglia arrivi solo il voto finale**. Quindi:

1. **Accesso del compositore.** Il compositore è un'app nel browser: entra nel registro con
   l'accesso del docente (OAuth 2 con codice e PKCE, client pubblico registrato dalla scuola), con
   permessi stretti: leggere le verifiche del docente e l'elenco delle loro classi, mandare voti
   proposti. Niente altro (non vede assenze, note, PEI, famiglie). Il docente può revocare
   l'accesso dal registro; ogni chiamata finisce in `audit_log` con il client.
2. **Proposte, non voti.** Quello che arriva è una proposta per studente (voto, e se il docente vuole
   i punti); diventa voto solo con la conferma del docente nel registro, e da lì è un atto come gli
   altri (si annulla, non si cancella).
3. **Solo il voto finale esce.** Punti, risposte, correzioni domanda per domanda e il file della prova
   restano al compositore o, se salvati, visibili **solo** al docente e alla presidenza: mai negli
   endpoint di studenti e famiglie, e il test lo controlla. Al voto si può aggiungere il commento
   del docente, come agli altri voti.
4. Il compositore non conserva i nomi: li prende dal registro al momento e li tiene solo nella
   pagina aperta.

Da fare in due passi: prima l'accesso del client e le proposte nell'API (questo repository), poi
nel repository del compositore il bottone «Manda al registro» in `Correggi.tsx`.

Fatto il 8/11: primo passo nel registro (OAuth 2 + PKCE per gli strumenti della scuola, `/client/…`, proposte confermate dal docente in `/strumenti`, punti mai a studenti e famiglie).

Fatto il 18/11 anche il secondo passo, nel compositore (`tools/verifiche` a c7f2a9e): «Collega il registro»
(indirizzo dell'API obbligatorio, PKCE, pagina di ritorno sul sito del compositore) e «Manda al registro»
in «Correggi», che manda i voti come proposte; i nomi presi dal registro restano nella pagina aperta.
Resta da provare il giro completo dal vivo, con il compositore e il registro avviati insieme.
