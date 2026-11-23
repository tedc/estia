# LEZ-12 — «Lezioni»: le immagini come allegati, Commons e i crediti

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Lezioni (registro e app)
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: gli allegati del cassetto del docente (TOOL-48, TOOL-50) (`packages/db/src/schema/attachments.ts`, `ATTACHMENT_OWNER_KINDS` in
  `packages/domain/src/vocabulary.ts`); il modulo della presentazione dell'API (LEZ-6); il modulo dell'immagine in
  apps/lezioni
- Esempio: `docs/tasks/TOOL-50.md`; il diritto d'autore nel piano `docs/plans/2026-11-21-lezioni.md` §8
- Controllo: e2e (carica un'immagine, aggiungi un file di Commons finto con licenza letta, una lettura fallita dà
  «sconosciuta», la pagina dei crediti elenca ogni immagine), `pnpm check`

Una LIM ha spesso una rete debole: un collegamento a Commons si rompe in classe. Dipende da LEZ-11, TOOL-50,
LEZ-25 e LEZ-32.

Fatto quando:

1. Le immagini caricate sono allegati della scuola (`school_id`, RLS), condivisi per riferimento fra le versioni
   e mai cancellati.
2. Un file di Commons aggiunto si copia come allegato (se LEZ-32 lo conferma) con licenza e autore letti in quel
   momento: una richiesta dopo l'altra, niente SVG, una lettura fallita dà `unknown`. Il nome del file non si
   cerca mai dal titolo della slide.
3. **Crediti**: una slide o pagina facoltativa in fondo, fatta da sola, con autore, licenza e fonte di ogni
   immagine (CC BY e CC BY-SA sempre); le immagini art. 70-bis con la fonte citata.
4. Una stessa immagine due volte nella stessa presentazione dà un avviso.

Nota dell'integrazione di LEZ-7 (23/11): dentro il registro una versione del cassetto è al più 1 MB
(`DRAWER_CONTENT_MAX_BYTES`), e un'immagine presa dal computer sta nella lezione come data URL: una lezione con
una foto grande non si salva e «Scrivi» lo dice. Con le immagini come allegati il limite non pesa più.
