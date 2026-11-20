# Audit di sicurezza del 20/11/2026

Revisione interna del registro, fatta da agenti AI sul codice e sull'ambiente di sviluppo locale.
Non sostituisce un test di intrusione di terzi né la verifica della configurazione di produzione
(scheda [SEC-22](../tasks/SEC-22.md)).

## 1. Ambito e metodo

**Ambito.** Il repository al 20/11 (ramo `main`, con le modifiche di SUB-9 non ancora committate),
l'API su `localhost:3101`, la webapp su `localhost:3100`, il Postgres di sviluppo su `:5433`.
Otto aree:

| Area                        | Cosa è stato guardato                                                              |
|-----------------------------|------------------------------------------------------------------------------------|
| Accesso e sessioni          | Better Auth 1.7.10, SPID/CIE, password, sessioni, `/accedi`                        |
| Autorizzazione              | 760 operazioni OpenAPI, 87 controller, accesso per ruolo e per oggetto             |
| Multi-tenant e database     | RLS su 190 tabelle, permessi dei ruoli, funzioni `SECURITY DEFINER`, trigger       |
| Pagine pubbliche            | albo, libri di testo, modulo MAD, `/oauth/token`, limitatore, proxy                |
| Strumenti esterni           | OAuth con PKCE, token, ambiti, revoca, pagina di consenso `/collega`               |
| File e input                | caricamenti, antivirus, tipi di file, scaricamenti, CSV, intestazioni HTTP         |
| Segreti, dipendenze, deploy | storia git, `config.ts`, Dockerfile, compose, CI, `pnpm audit`                     |
| Privacy e worker            | dati particolari, `audit_log`, conservazione, notifiche, diritti degli interessati |

**Metodo.** Per ogni area: lettura del codice e delle librerie in `node_modules`, prove dal vivo con
utenti di prova inventati, poi una seconda verifica indipendente di ogni risultato. La seconda verifica
ha confermato tutti i risultati, nessuno è stato smentito, diversi sono stati abbassati di gravità.
Nessun carico, nessun servizio esterno, nessun database diverso da quello di sviluppo.

**Gravità.** Alta: un estraneo o l'utente di un'altra scuola arriva ai dati dei minori o firma atti.
Media: serve un utente interno, o manca un controllo che uno standard richiede. Bassa: difesa in
profondità, configurazione sbagliata, impatto limitato. Informativa: irrobustimento.

**Residui nel database di sviluppo.** Le prove hanno lasciato righe inventate: l'iscrizione
`mbr_mh1v3zhcv8e3cbbtdwn1`, sei utenti ATA e referenti di prova, l'utente
`nuovo.docente.secaudit@example.test`, la scuola `DEV3qx2baz` creata a metà, alcune righe di
verifica del reset della password. Gli atti creati sono stati annullati. Si possono rigenerare con
`pnpm demo:school`.

## 2. Sintesi

| Gravità     | Numero | Schede                               |
|-------------|--------|--------------------------------------|
| Alta        | 2      | SEC-1, SEC-2 (P0)                    |
| Media       | 11     | SEC-3 … SEC-12 (P1)                  |
| Bassa       | 26     | SEC-3, SEC-6, SEC-9, SEC-11 … SEC-21 |
| Informativa | 7      | SEC-16, SEC-17, SEC-18, SEC-19       |
| **Totale**  | **46** | 21 schede di lavoro + SEC-22 (umano) |

I risultati segnalati da più aree (limiti di accesso, intestazioni HTTP, `TRUST_PROXY`, antivirus,
CV della MAD) sono contati una volta sola.

| Area                        | Alta | Media | Bassa | Info |
|-----------------------------|-----:|------:|------:|-----:|
| Accesso e sessioni          |    1 |     5 |     3 |    1 |
| Autorizzazione              |    0 |     3 |     2 |    0 |
| Multi-tenant e database     |    1 |     0 |     1 |    0 |
| Pagine pubbliche            |    0 |     1 |     5 |    1 |
| Strumenti esterni           |    0 |     0 |     2 |    2 |
| File e input                |    0 |     0 |     4 |    1 |
| Segreti, dipendenze, deploy |    0 |     0 |     6 |    2 |
| Privacy e worker            |    0 |     2 |     3 |    0 |

## 3. Risultati per gravità

### Alta

**A1. L'identità SPID/CIE si lega per sola email, e il codice fiscale non viene salvato** → SEC-1

- Dove: `apps/api/src/auth/identity.ts` (righe 27-35), `apps/api/src/auth/auth.ts` (righe 96-100,
  149-159), `apps/api/src/people/people.service.ts` (`linkStudentAccount`),
  `packages/contracts/src/people.ts`.
- Cosa: se nessun utente ha il codice fiscale dichiarato da SPID, si cerca per email. Il controllo
  `tax_code_mismatch` scatta solo se un codice fiscale è già salvato. Better Auth non salva il codice
  fiscale al primo collegamento, perché manca `updateUserInfoOnLink`. Gli account degli studenti non
  ricevono mai il codice fiscale. `docs/auth.md` dice il contrario.
- Impatto: chi ha uno SPID con la stessa email registrata entra nell'account. Caso realistico: una
  casella condivisa da due genitori, uno dei quali senza responsabilità genitoriale. Vede voti, assenze
  e note del minore, giustifica, firma prese visione.
- Correzione: salvare il codice fiscale al primo collegamento e poi rifiutare un codice diverso;
  copiare `students.tax_code` nell'account dello studente; al posto del ripiego silenzioso per email,
  un collegamento in attesa confermato dalla segreteria; un solo account `spid` e uno `cie` per utente;
  ogni collegamento in `audit_log`.
- Non riprodotto da capo a fondo: in sviluppo non c'è un fornitore SPID. Stabilito dal codice e dalla
  libreria.

**A2. Una password scelta dalla segreteria di una scuola vale anche nelle altre scuole della persona** → SEC-2

- Dove: `packages/contracts/src/people.ts` (`AddMemberSchema.password`),
  `apps/api/src/people/people.service.ts` (`findOrCreateUser`, `addMember`),
  `apps/api/src/secretariat/secretariat.service.ts` (invito solo se manca la password).
- Cosa: chi aggiunge una persona può sceglierne la password. Utenti e credenziali sono globali. Se la
  persona entra poi in una seconda scuola come docente, la seconda scuola non sa che qualcun altro
  conosce la password, e per impostazione predefinita il personale accede con la password.
- Impatto: la segreteria della scuola A entra come quel docente nella scuola B: legge e scrive voti,
  assenze e note dei minori di B, a nome del docente. È una rottura dell'isolamento tra scuole a
  livello di accesso. Serve un amministratore infedele o compromesso e una persona condivisa, caso
  comune per i docenti su più scuole.
- Correzione: togliere `password` dal contratto; solo l'invito monouso che la persona usa da sé;
  invalidare o marcare da cambiare le password già scelte da un amministratore; registrare e
  notificare l'aggancio di un utente esistente a una nuova scuola.

### Media

**M1. Nessun limite per account ai tentativi di accesso** → SEC-3
Solo il limite implicito di Better Auth: per indirizzo IP, in memoria, attivo solo in produzione, 3
tentativi ogni 10 secondi. La chiave dipende da `X-Forwarded-For` mandato dal client
(`apps/api/src/auth/routes.ts` inoltra tutte le intestazioni). Riprodotto fuori linea con
`NODE_ENV=production`: cambiando l'intestazione il limite non scatta mai; con più voci finisce in un
secchio comune che si può esaurire per tutti. Correzione: `rateLimit` esplicito con memoria condivisa,
`advanced.ipAddress` coerente con il proxy, contatore per account con attesa crescente, avviso.

**M2. Nessun secondo fattore per il personale** → SEC-4
Presidenza e segreteria entrano con la sola password (`docs/security.md` lo segna da fare).
`password_disabled_roles` è vuoto per impostazione predefinita. Correzione: TOTP con codici di riserva
o passkey, obbligatori per i ruoli amministrativi, parametro della scuola; il fattore resta sulla
sessione e lo controlla `SchoolContextGuard`.

**M3. Sessioni di 7 giorni che si allungano con l'uso** → SEC-5
Nessun limite di inattività né assoluto (`apps/api/src/auth/auth.ts`, righe 77-79). Sui PC di classe e
sulle LIM una sessione aperta resta valida. Correzione: durata breve, limite assoluto, inattività come
parametro della scuola, nuova autenticazione per le azioni sensibili.

**M4. Il reset della password non chiude le sessioni, e nessuno può chiuderle** → SEC-5
Manca `revokeSessionsOnPasswordReset`; non c'è «Esci da tutti i dispositivi» né un'azione della
segreteria. Chiudere l'iscrizione blocca la scuola ma lascia viva la sessione. Correzione: revoca al
reset, elenco dei dispositivi, azione registrata della presidenza.

**M5. Tutti gli endpoint di Better Auth sono esposti** → SEC-6
`/api/auth/*` passa tutto. Riprodotto: un docente cambia il proprio nome con `update-user` (risposta
200, nessuna riga in `audit_log`), e il nome cambia anche sui messaggi e sulle circolari già inviati,
perché il nome dell'autore si legge dal vivo. Correzione: elenco chiuso dei percorsi inoltrati; cambio
del nome solo dalla segreteria, registrato; nome dell'autore fissato sull'atto.

**M6. La segreteria registra e annulla atti dei docenti e del consiglio in ogni classe** → SEC-7
`requireClassRegisterAccess` e `requireCouncilChair` (`apps/api/src/common/access.ts`) lasciano passare
`isAdmin` prima di ogni controllo sulla materia. Segreteria, DSGA e ufficio alunni possono mettere voti
a proprio nome, note disciplinari, annullare voti di altri, aprire e chiudere scrutini, concedere
deroghe sulle assenze. Riprodotto nel database di sviluppo. Tutto è registrato e annullabile, ma voti
ed esiti si cambiano fuori dalla competenza di docenti, consiglio e presidenza. Correzione: una
capacità solo della presidenza al posto di `isAdmin`; alla segreteria resta la trascrizione di atti
su carta con il firmatario vero.

**M7. Oracolo di identità tra scuole** → SEC-8
`findOrCreateUser` cerca l'email su tutta la piattaforma. Chi amministra la scuola A sa se un'email
esiste, ne legge il nome scelto da un'altra scuola, prova un codice fiscale (`tax_code_mismatch`) e
aggancia la persona alla scuola A senza consenso. Correzione: invito in attesa, stessa risposta in
ogni caso, nome per iscrizione.

**M8. Ogni docente legge l'anagrafe della scuola** → SEC-9
Riprodotto con un docente senza cattedre: `GET /students` (nomi e date di nascita di tutti),
`GET /members` (email e ruoli, anche di studenti e genitori), `GET /classes/:id/enrollments` di classi
non sue. La webapp carica `/members` per ogni sessione del personale
(`apps/web/src/components/session.tsx`). Correzione: questi elenchi alla segreteria, o filtrati sulle
classi del docente; ai docenti `/staff-members`.

**M9. Le letture di dati particolari non finiscono in `audit_log`** → SEC-10
Bisogni dei piani (base L.104/DSA), provvedimenti disciplinari, esoneri (anche di religione), elenco
degli allegati dei piani passano da `actions.read`. Lo sono già le note sanitarie e i piani. Lo chiede
`docs/rules/privacy-ai.md`. Correzione: lettura registrata, senza contenuto, e un controllo che segnali
`specialRelation()` dentro `actions.read`.

**M10. `audit_log` non si consulta** → SEC-11
Nessun endpoint lo legge, anche se `registro_app` ha già `SELECT` con RLS. Il dirigente e il DPO non
possono rispondere a «chi ha aperto il PEI» né indagare una violazione. Correzione: `GET /audit-log` in
sola lettura, con capacità dedicata, filtri, paginazione, e la consultazione stessa registrata.

**M11. Cancellare una MAD lascia il CV nello storage** → SEC-12 (e FUP-45)
`eraseDueMad` azzera la chiave ma non cancella il file; `FileStorage` non ha `delete`. La chiave è
casuale: il file resta orfano per sempre, e `audit_log` dice `mad.erase`. Già nota come FUP-45.

### Bassa

| N.  | Risultato                                                                                                                           | Scheda |
|-----|-------------------------------------------------------------------------------------------------------------------------------------|--------|
| B1  | `/accedi` prima dell'idratazione invia il modulo in GET, con la password nell'indirizzo                                             | SEC-13 |
| B2  | `GET /api/auth/list-sessions` restituisce il token di ogni sessione (non riutilizzabile senza `AUTH_SECRET`)                        | SEC-6  |
| B3  | Accessi riusciti e falliti, collegamenti SPID, reset e uscite non vanno in `audit_log`                                              | SEC-11 |
| B4  | Una supplenza (anche futura) apre tutto lo storico delle assenze della classe; il join sulle iscrizioni non ha date                 | SEC-9  |
| B5  | La segreteria del personale registra le proprie timbrature, chiude il proprio mese e si accredita ore                               | SEC-14 |
| B6  | `textbook_cap_motivations` non ha il trigger `guard_cancellation`: un annullamento si può togliere nel database                     | SEC-15 |
| B7  | Nessuna intestazione di sicurezza su web e API (CSP, `frame-ancestors`, HSTS, `nosniff`, `Referrer-Policy`); `X-Powered-By` esposto | SEC-13 |
| B8  | Le risposte JSON autenticate non hanno `Cache-Control: no-store`                                                                    | SEC-13 |
| B9  | `TRUST_PROXY=true` si fida di ogni passaggio di `X-Forwarded-For`; Better Auth non ha `trustedProxies`                              | SEC-3  |
| B10 | Il limitatore pubblico usa l'indirizzo IPv6 intero, non il /64                                                                      | SEC-3  |
| B11 | Una MAD confermata con il codice fiscale di un altro nasconde la sua offerta valida                                                 | SEC-12 |
| B12 | I CV caricati prima della conferma, senza account, riempiono lo storage                                                             | SEC-12 |
| B13 | Le MAD confermate creano voci di protocollo senza tetto per scuola                                                                  | SEC-12 |
| B14 | Ridurre gli ambiti o la durata di uno strumento non tocca i token già emessi                                                        | SEC-16 |
| B15 | Lo strumento non può revocare il proprio token (manca RFC 7009)                                                                     | SEC-16 |
| B16 | In produzione l'antivirus predefinito è quello di prova (solo EICAR); `none` è accettato                                            | SEC-17 |
| B17 | In produzione il driver PEC può essere solo `fake`: si protocollano PEC mai spedite                                                 | SEC-17 |
| B18 | In produzione si accettano l'`AUTH_SECRET` di esempio e indirizzi `http://`, quindi cookie senza `Secure`                           | SEC-17 |
| B19 | Qualsiasi ZIP passa per docx, xlsx, odt, ods guardando solo l'estensione                                                            | SEC-18 |
| B20 | 14 file di prova sono committati in `apps/web/storage`; la cartella dello storage dipende dalla cartella di lavoro                  | SEC-18 |
| B21 | Dipendenze con avvisi noti (next 16.4.2, fastify 5.12.5, fast-uri), oggi non raggiungibili                                          | SEC-19 |
| B22 | `ci.yml` senza `permissions` e senza `persist-credentials: false`; azioni fissate per tag                                           | SEC-19 |
| B23 | Il Postgres di sviluppo ascolta su tutte le interfacce con il superutente                                                           | SEC-19 |
| B24 | Tempi di conservazione non definiti per quasi tutti i dati; l'unica cancellazione è la MAD                                          | SEC-21 |
| B25 | Nessuna esportazione dei propri dati (art. 15 e 20 GDPR)                                                                            | SEC-21 |
| B26 | Uscire non revoca l'iscrizione alle notifiche push: il dispositivo condiviso continua a riceverle                                   | SEC-20 |

Note sulle gravità. Le intestazioni (B7) sono bassa per tre verifiche su quattro: il cookie di
sessione è `SameSite=Lax`, quindi una pagina incorniciata da un altro sito appare senza sessione;
resta il caso dello stesso sito e la mancanza di una seconda difesa contro un XSS. `TRUST_PROXY` (B9)
conta solo dietro un proxy che aggiunge l'intestazione (nginx con `$proxy_add_x_forwarded_for`);
Traefik, Coolify e Caddy con le impostazioni predefinite non sono esposti.

### Informativa

| N. | Risultato                                                                                       | Scheda |
|----|-------------------------------------------------------------------------------------------------|--------|
| I1 | SPID/CIE senza `requireIdTokenVerification`: senza JWKS l'ID token non si verifica              | SEC-17 |
| I2 | Swagger, OpenAPI completo e stato del database su `/health` pubblici ovunque (scelta voluta)    | SEC-17 |
| I3 | La revoca per riuso del codice OAuth è attribuita al docente (`human`) invece che al sistema    | SEC-16 |
| I4 | Gli errori di `/oauth/token` e i 401 di `/client` non seguono RFC 6749 §5.2 e RFC 6750 §3       | SEC-16 |
| I5 | `S3_ENDPOINT` può essere `http://`; lo scaricamento non confronta lo sha256 salvato             | SEC-18 |
| I6 | Compose di produzione senza irrobustimento dei contenitori né reti separate; Postgres senza TLS | SEC-19 |
| I7 | Backup e cifratura a riposo per chi installa in proprio: solo una riga in `docs/deploy.md`      | SEC-19 |

## 4. Cosa è già solido

- **RLS.** Tutte le 190 tabelle hanno RLS e una policy. 187 usano la stessa condizione su
  `app.school_id`. `registro_app` non è superutente, non ha `BYPASSRLS`, non possiede le tabelle.
  Le tabelle di accesso sono solo di `registro_auth`. `withTenant()` imposta la scuola per la sola
  transazione. Nessun accesso ai dati di scuola fuori da `withTenant()`.
- **Chiavi esterne.** Ogni chiave verso una tabella di scuola ha anche la chiave composta con
  `school_id`: zero violazioni.
- **Atti in sola aggiunta.** Sulle tabelle degli atti `UPDATE` è concesso solo sulle colonne di
  annullamento, protette da trigger (tranne B6). `audit_log` ha solo `INSERT` e `SELECT`, con un test.
- **Funzioni `SECURITY DEFINER`.** 11, tutte con `search_path` fisso, SQL senza costruzione dinamica.
- **Iniezione.** Nessun `sql.raw` né SQL costruito a stringhe. Zod toglie le chiavi sconosciute:
  nessuna assegnazione di massa. CSV protetti dalle formule, XML con escape, PDF senza HTML.
- **Autorizzazione per oggetto.** 31 percorsi `/students/{id}/*` provati con il genitore di un altro,
  un altro studente e un docente senza classe: tutti 403. Gli ATA non vedono dati degli studenti.
  Scritture nella materia o nella classe sbagliata, giustificazioni, conferimento dei ruoli, impostazioni
  di accesso: tutte rifiutate correttamente.
- **Accesso.** Stesso messaggio per email sconosciuta e password sbagliata, nessuna differenza di
  tempo. Nuovo token a ogni accesso. Controllo dell'origine (403), redirect aperti rifiutati, PKCE e
  `state` su SPID/CIE, cookie `HttpOnly` e `SameSite=Lax`. Le famiglie non possono usare la password.
- **Strumenti esterni.** PKCE solo S256, confronto a tempo costante, codici di 60 secondi monouso,
  riuso che revoca il token, solo hash salvati, redirect esatto, token legato alla scuola, ogni
  chiamata registrata con `clientId` e `grantId`.
- **File.** Antivirus che fallisce chiuso, tipo riconosciuto dai primi byte, nomi puliti, scaricamenti
  sempre `attachment` con `nosniff` e `no-store`, nessun URL prefirmato.
- **Segreti e immagini.** Nessuna chiave in 522 commit. Immagini non root, codice di root, script di
  installazione disattivati. SMTP con STARTTLS e controllo del certificato, nessun CRLF nelle
  intestazioni. Push solo verso fornitori ammessi, senza contenuto dell'atto. Log senza dati personali.
- **Dati particolari.** Note sanitarie e piani: letture e rifiuti registrati.
- **Configurazione.** Pagamenti e conservazione finti rifiutati in produzione (il modello da estendere
  in SEC-17).

## 5. OWASP ASVS 4.0.3

| Capitolo                   | Esito         | Note                                                            |
|----------------------------|---------------|-----------------------------------------------------------------|
| V1 Architettura            | Parziale      | Livelli e RLS solidi; manca la gestione del proxy (SEC-3)       |
| V2 Autenticazione          | Non conforme  | A1, A2, M1, M2 (SEC-1, SEC-2, SEC-3, SEC-4)                     |
| V3 Sessioni                | Non conforme  | M3, M4, B2, B15 (SEC-5, SEC-6, SEC-16)                          |
| V4 Controllo degli accessi | Parziale      | Per oggetto solido; M6, M7, M8, B4, B5 (SEC-7, 8, 9, 14)        |
| V5 Validazione e codifica  | Conforme      | Zod, nessuna iniezione, CSV e XML protetti                      |
| V6 Crittografia            | Parziale      | Token con 256 bit e hash; B18, I5 (SEC-17, SEC-18)              |
| V7 Errori e log            | Non conforme  | M9, M10, B3 (SEC-10, SEC-11); log senza dati personali          |
| V8 Protezione dei dati     | Parziale      | B1, B8, B24, B25, B26 (SEC-13, SEC-20, SEC-21)                  |
| V9 Comunicazioni           | Da verificare | TLS dal proxy di produzione (SEC-22); SMTP con TLS              |
| V10 Codice malevolo        | Parziale      | B21, B22 (SEC-19)                                               |
| V11 Logica di business     | Parziale      | B11, B12, B13 (SEC-12)                                          |
| V12 File e risorse         | Parziale      | Antivirus e scaricamenti solidi; M11, B16, B19 (SEC-12, 17, 18) |
| V13 API                    | Parziale      | Codici di errore stabili; M5, B14 (SEC-6, SEC-16)               |
| V14 Configurazione         | Non conforme  | B7, B16, B17, B18, I6 (SEC-13, SEC-17, SEC-19)                  |

## 6. Cosa non si è potuto verificare in locale

In [SEC-22](../tasks/SEC-22.md), livello umano:

- la configurazione di produzione vera: proxy, TLS e HSTS, `X-Forwarded-For`, variabili d'ambiente,
  backup e chiavi, rete dei contenitori;
- un flusso SPID/CIE reale con iam-proxy-italia (A1 è stabilito dal codice);
- il limitatore di Better Auth in produzione (simulato fuori linea);
- un test di intrusione fatto da terzi;
- i requisiti ACN per i servizi cloud della PA e le misure minime AgID, con la documentazione richiesta;
- le decisioni con il DPO sui tempi di conservazione (con PLAN-7);
- il sottomodulo `tools/verifiche` (fuori ambito);
- `pnpm audit` non è stato ripetuto nella seconda verifica, perché chiama il registro npm esterno.

## 7. Schede

| Scheda                       | Titolo                                                         | Priorità | Livello   |
|------------------------------|----------------------------------------------------------------|----------|-----------|
| [SEC-1](../tasks/SEC-1.md)   | SPID e CIE legati al codice fiscale, non all'email             | P0       | difficile |
| [SEC-2](../tasks/SEC-2.md)   | Nessuna password scelta da un amministratore                   | P0       | media     |
| [SEC-3](../tasks/SEC-3.md)   | Limiti ai tentativi di accesso e fiducia nel proxy             | P1       | difficile |
| [SEC-4](../tasks/SEC-4.md)   | Secondo fattore per il personale                               | P1       | difficile |
| [SEC-5](../tasks/SEC-5.md)   | Durata delle sessioni e uscita da tutti i dispositivi          | P1       | media     |
| [SEC-6](../tasks/SEC-6.md)   | Solo gli endpoint di Better Auth che servono                   | P1       | media     |
| [SEC-7](../tasks/SEC-7.md)   | Gli atti dei docenti e del consiglio non sono della segreteria | P1       | difficile |
| [SEC-8](../tasks/SEC-8.md)   | Nessun oracolo di identità tra scuole                          | P1       | difficile |
| [SEC-9](../tasks/SEC-9.md)   | Anagrafe e assenze solo a chi serve                            | P1       | media     |
| [SEC-10](../tasks/SEC-10.md) | Ogni lettura di dati particolari in `audit_log`                | P1       | media     |
| [SEC-11](../tasks/SEC-11.md) | Consultare `audit_log` e registrare gli accessi                | P1       | media     |
| [SEC-12](../tasks/SEC-12.md) | Il modulo MAD pubblico: file, duplicati, tetti                 | P1       | media     |
| [SEC-13](../tasks/SEC-13.md) | Intestazioni di sicurezza su web e API                         | P1       | facile    |
| [SEC-14](../tasks/SEC-14.md) | Nessuno timbra né accredita ore per sé                         | P2       | facile    |
| [SEC-15](../tasks/SEC-15.md) | Trigger di annullamento su `textbook_cap_motivations`          | P2       | facile    |
| [SEC-16](../tasks/SEC-16.md) | Strumenti esterni: ambiti, revoca, attribuzione                | P2       | media     |
| [SEC-17](../tasks/SEC-17.md) | Configurazione di produzione che fallisce subito               | P1       | facile    |
| [SEC-18](../tasks/SEC-18.md) | File: archivi Office veri, storage fuori dal repository        | P2       | media     |
| [SEC-19](../tasks/SEC-19.md) | Dipendenze, CI e contenitori                                   | P2       | facile    |
| [SEC-20](../tasks/SEC-20.md) | Uscire revoca le notifiche push del dispositivo                | P2       | facile    |
| [SEC-21](../tasks/SEC-21.md) | Esportazione dei dati e tempi di conservazione                 | P2       | difficile |
| [SEC-22](../tasks/SEC-22.md) | Verifiche fuori dal repository: produzione, intrusione, ACN    | P1       | umano     |
