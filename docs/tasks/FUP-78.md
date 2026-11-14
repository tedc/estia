# FUP-78 — Resoconti delle sedute: alias espliciti e note sulle anomalie

- Priorità: P2
- Area: Organi, resoconti di connessione
- Livello: difficile
- Chi: —
- File: `apps/api/src/meeting-connections/`, `packages/contracts/src/meeting-connections.ts`, `packages/domain/src/meeting-connections.ts`, `packages/db/src/schema/meeting-connections.ts`
- Esempio: abbinamento esatto e snapshot in `docs/meeting-connections.md`; annullamento in `packages/db/drizzle/0282_meeting_connections_rls.sql`
- Controllo: test dominio e API per collisioni, alias revocato, cambio email, duplicati e storico; test DB per RLS, stessa seduta e sola aggiunta; poi `pnpm check`
- Fatto quando: La scuola può dichiarare un alias dell'account usato nelle riunioni con autore,
  motivo e data, senza dedurlo dal nome o dal dominio e senza presentarlo come verifica
  dell'identità. Collisioni restano ambigue. Presidente, segretario e amministrazione autorizzata
  possono aggiungere una nota di chiarimento a una riga o a un mancato riscontro, annullabile con
  motivo e protetta come il resoconto (anche per il GLO). Le note non segnano presenti/assenti e
  non riscrivono CSV normalizzato o abbinamenti già importati; l'eventuale riconciliazione
  successiva è una nuova evidenza tracciata. La lettura distingue snapshot, chiarimenti e appello
  attuale. Audit solo con id e conteggi, non testo, email o nomi.

Prima di implementare: concordare con la scuola chi dichiara e revoca gli alias, la loro validità
temporale e la conservazione con il DPO. Non aggiungere note libere per diagnosi o motivazioni
personali. Oggi non ci sono alias istituzionali né chiarimenti persistenti sulle anomalie.
