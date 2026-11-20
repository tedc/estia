# ORD-20 — Registro di sezione dell'infanzia

- Priorità: P1
- Area: Registro › Infanzia
- Livello: difficile
- Chi: —
- File: il registro in `apps/web/src/components/register/` e `apps/web/src/app/(app)/classi/[id]/`, le
  presenze in `packages/db/src/schema/register.ts`, le materie in `packages/db/src/schema/structure.ts`
- Esempio: l'appello del registro di classe in `apps/web/src/components/register/`
- Controllo: test di dominio, e2e dell'API e della webapp sul tablet con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. All'infanzia non ci sono ore di lezione, materie e
voti: ci sono presenze a mattino e pomeriggio, entrata flessibile, campi di esperienza, attività. Dopo
ORD-2.

Fatto quando:

1. **L'appello è a giornata o a fasce** (mattino, mensa, pomeriggio), con entrata e uscita all'ora
   vera; le fasce sono un parametro della scuola.
2. **I campi di esperienza** sono materie senza voto: un segno sulla materia, o una regola dell'ordine,
   così il registro non chiede voti né medie.
3. **Le attività del giorno** si scrivono per la sezione, come gli argomenti delle lezioni, firmate dai
   docenti di sezione.
4. **L'ambientamento** dei nuovi iscritti a orario ridotto, giorno per giorno, senza contarlo come
   assenza.
5. **Deleghe al ritiro** e uscite si vedono nel registro di sezione, come oggi per gli altri ordini.
6. Sezioni con bambini di 3, 4 e 5 anni insieme, con la fascia d'età di ognuno dalla data di nascita.
7. **Carta e registro**: la scuola sceglie se l'appello di sezione si fa in registro, su carta o in
   entrambi (`ActChannel` in `packages/domain/src/paper-or-register.ts`, il registro su carta di
   `packages/db/src/schema/paper-register.ts`); una presenza sbagliata si annulla con motivo, come oggi.
