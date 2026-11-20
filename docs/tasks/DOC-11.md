# DOC-11 — Programmazione di team della primaria e di sezione dell'infanzia

- Priorità: P2
- Area: Documenti › Primaria e infanzia
- Livello: media
- Chi: —
- File: organi, sedute e verbali in `packages/db/src/schema/bodies.ts` (`collegial_bodies`, `body_meetings`,
  `meeting_attendance`, `meeting_minutes`), `BODY_KINDS` in `packages/domain/src/vocabulary.ts`, il servizio
  `apps/api/src/bodies`
- Esempio: il verbale di una seduta con presenze e firme (HYB-7)
- Controllo: e2e dell'API (incontro settimanale ripetuto, presenze, verbale dal modello) e della webapp con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: il registro copre ogni ordine di scuola e automatizza ogni documento. Nella primaria il
team scrive ogni settimana la programmazione, spesso su un quaderno; nell'infanzia c'è la programmazione di
sezione. Dipende da ORD-16 (organi di ogni ordine) e ORD-18 (team della primaria).

Fatto quando:

1. **Incontro di team ricorrente con le presenze**: lo fa ORD-18 (punto 4) sull'organo «team» di ORD-16; qui
   si usa e non si rifà. Giorno e ore li sceglie la scuola.
2. **Verbale dal modello**: la scuola sceglie le sezioni (valore iniziale: attività della settimana per
   disciplina, osservazioni, accordi); gli argomenti delle lezioni firmate si propongono come bozza.
3. **Programmazione di sezione** dell'infanzia come modello (DOC-1) di ambito «classe», con i campi
   d'esperienza scelti dalla scuola (nessun elenco fisso nel codice; i campi come materie senza voto sono di
   ORD-20).
4. Consiglio di interclasse e di intersezione: oggi mancano in `BODY_KINDS`; li aggiunge in fondo ORD-16.
   Questa scheda li usa e non li duplica.
5. Carta: il quaderno si può ancora usare, con la scansione e la registrazione (DOC-6).
