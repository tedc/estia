# INF-3 — Nome del progetto

- Priorità: P0
- Area: 
- Livello: umano
- Chi: nome scelto dall'umano il 19/11/2026: Estia; prima identità applicata
- File: `docs/brand.md`, `publiccode.yml`, `README.md`, testi di presentazione nell'API
- Esempio: —
- Controllo: `pnpm check`, `pnpm build`
- Fatto quando: nome e identità approvati; testi di presentazione del prodotto allineati anche
  nell'autenticazione e nelle notifiche del backend; disponibilità di nome, marchio e dominio
  verificata prima del lancio pubblico.

## Stato al 19/11/2026

Nome scelto: **Estia**. Prima direzione visiva terracotta/avorio applicata a login, barra laterale,
metadata, PWA, README e publiccode, poi rifiutata dall'umano per palette e tipografia.
`docs/design/estia.html` ora mostra lo studio 02: contemporanea ma non elettrica, blu ardesia
e Helvetica Neue; pittogramma ancora da rifinire. Solo anteprima: app non aggiornata alla
nuova proposta. Studio 03: colori e font dello studio 02 piacciono; azzurro reso meno neutro
(fiordaliso), confronto tra «e» aperta e soglia più decisa; payoff in prova «La scuola è di tutti.»
oppure «La scuola, insieme.». Stato in `docs/brand.md`. Da rivedere con l'umano e completare i testi backend.

Revisione successiva: «e» scartata perché ricorda l'euro; preferita la soglia precedente, ancora
non del tutto convincente. Tavola ripristinata sulla soglia originale e variante più decisa.

20/11: ripristinato il payoff preferito «La scuola, insieme.». L'omino originale sembra una «I»
nella cupola: non scartarlo, affiancata in tavola una variante con testa e spalle
(`docs/design/estia-mark-person.svg`). Pittogramma ancora da scegliere, app invariata.

Ulteriore proposta C: tre persone attorno a uno spazio comune, senza cupola
(`docs/design/estia-mark-community.svg`). Tre versioni affiancate in tavola. Il minisito
`site/index.html` mantiene per ora il segno originale provvisorio; pubblicazione in `docs/site.md`.

Non rinominare pacchetti `@registro/*`, database, cookie o storage: sono identificatori tecnici,
non il marchio. Non sostituire il termine funzionale «registro» (registro di classe, protocollo).
