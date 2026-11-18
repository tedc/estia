# GRP-1 — Gruppi di lingua e registri dei corsi, in pochi tocchi

- Priorità: P1
- Area: Registro di classe › Gruppi; Recupero e potenziamento
- Livello: difficile
- Chi: —
- File: gruppi in `packages/db/src/schema/people.ts` (`study_groups`, `study_group_members`) e
  `STUDY_GROUP_KINDS` in `packages/domain/src/vocabulary.ts`, la pagina `apps/web/src/app/(app)/segreteria/gruppi/page.tsx`;
  corsi in `packages/db/src/schema/support.ts` (`support_courses`, `support_enrollments`, `support_sessions`,
  `support_attendance`) e `apps/web/src/app/(app)/recupero/page.tsx`; il registro di classe in
  `apps/web/src/app/(app)/classi/[id]/` e `apps/web/src/components/register/`
- Esempio: le lezioni di un gruppo nel registro (`studyGroupId` delle lezioni) e le verifiche di gruppo (REG-6)
- Controllo: e2e dell'API e della webapp sui due giri qui sotto, con `expectAccessible`, poi `pnpm check`

Chiesto dall'umano il 18/11: «tool comodi: la creazione di gruppi per le lingue come fa Spaggiari, con
registri per chi fa lingue diverse in una sola classe, oppure i registri virtuali per i corsi pomeridiani
(potenziamento L2 o matematica, corsi di recupero): deve essere uno strumento semplice».

## Com'è oggi

- I **gruppi** (religione, alternativa, articolazione, lingua, altro) esistono anche fra più classi e le
  lezioni si firmano per un gruppo, ma li crea solo la segreteria da `/segreteria/gruppi`, uno per uno,
  aggiungendo gli studenti a mano.
- I **corsi** di recupero, sportello e potenziamento esistono in `/recupero` con iscritti di più classi,
  incontri (data, durata, argomento), presenze e esito, ma non hanno il registro vero: niente orario
  ricorrente, voti, compiti, firma come lezione, posto in «Oggi».

## Fatto quando

1. **«Dividi la classe»** dalla pagina della classe: si sceglie la materia (per esempio la seconda
   lingua), si creano i gruppi (Francese, Spagnolo, Tedesco), si mettono gli studenti con una spunta o
   prendendo la scelta fatta all'iscrizione, si dà a ogni gruppo il suo docente: il registro crea le
   cattedre del gruppo. Anche fra classi diverse (classi aperte: 3ª A e 3ª B insieme a Francese).
2. **Il registro del gruppo** è il registro di classe ristretto ai suoi studenti: appello, firma e
   argomento, voti, verifiche e compiti, agenda; nella classe intera l'ora mostra le lezioni dei gruppi
   affiancate, e ogni studente ha una lezione sola per ora.
3. **Registro di un corso** in una schermata: nome, tipo da un elenco della scuola (valore iniziale:
   recupero, sportello, potenziamento, certificazione linguistica, progetto), docenti, studenti da qualsiasi
   classe (cerca, classe intera, o per recupero chi ha la carenza in quella materia dallo scrutinio),
   calendario ricorrente (giorni, ore, aula, dal… al…). Ne esce un registro vero: appello con la stessa
   schermata, firma e argomento, voti e compiti, materiali (DID-1), note. Si parte dai corsi di oggi
   (`support_courses`), non si fa un secondo sistema.
4. **I voti del corso** contano nella media della materia solo se la scuola lo sceglie (valore iniziale:
   no; il recupero ha il suo esito come oggi).
5. **Dove si vede**: le ore dei corsi stanno in «Oggi» e nel tasto «Appello» (UI-4) del docente, e
   nell'agenda di studenti e famiglie; le assenze del corso non contano per la validità dell'anno se non
   è orario curricolare (scelta della scuola).
6. **Chi crea**: segreteria e presidenza sempre; il coordinatore per i gruppi della sua classe e il docente
   per i suoi corsi, se la scuola lo sceglie (valore iniziale: sì).
7. **Veloce l'anno dopo**: «copia dall'anno scorso» per gruppi e corsi; a fine corso l'attestato con le
   ore frequentate si stampa e si scarica (forme ibride).
