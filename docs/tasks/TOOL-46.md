# TOOL-46 — «Supplenze»: l'orario cifrato con una password?

- Priorità: P2 (solo da solo: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: da solo (dentro il registro i dati stanno nel registro)
- Livello: umano
- Chi: — (serve una decisione dell'umano)
- File: il salvataggio `packages/tool-kit/src/document.ts` e `packages/tool-kit/src/react/use-tool-document.ts`
  (copia nel browser e file in chiaro), `apps/supplenze/src/app/privacy/page.tsx`, `docs/rules/privacy-ai.md`
- Esempio: nel vecchio strumento, teachers-table: src/crypto.js (AES-GCM con chiave da PBKDF2),
  scripts/cifra-orario.mjs e scripts/crea-pagina.mjs (una sola pagina che si apre da `file://` e chiede la
  password una volta per versione dell'orario), src/app.js (`vistaPassword`, `leggiBusta`, `avvio`), solo il codice
- Controllo: la decisione in `docs/decisions.md`; se si fa, test del tool-kit (cifra, decifra, password
  sbagliata) e e2e di `apps/supplenze`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Il vecchio strumento teneva l'orario (nomi dei docenti, classi,
ore) cifrato: una pagina sola da aprire anche da `file://`, con la password chiesta una volta. Il nuovo tiene nel
browser e nel file tutto in chiaro, e nessuna decisione lo ha scartato. Con WebCrypto si può fare nel browser
senza server.

**Solo da solo** (decisione 2026-11-21): dentro il registro l'orario e le assenze stanno nel registro, con
i suoi accessi, la RLS e `audit_log`, e lo strumento non tiene copie; la domanda vale per lo strumento da
solo, dove i nomi dei docenti stanno nel browser e nei file del referente. Per questo la scheda è P2.

Da decidere: (a) cifrare il file e la copia nel browser con una password (e che cosa succede se si dimentica:
niente recupero); (b) cifrare solo il file da passare ai colleghi; (c) non cifrare, perché nell'uso collegato i
dati stanno nel registro e da soli sono dati di lavoro del referente sul suo computer, e dirlo nella pagina
della privacy; (d) la pagina unica che si apre da `file://` serve ancora, o basta il sito pubblicato.

Fatto quando: la scelta è in `docs/decisions.md` e, se serve, c'è una scheda per farla (nel tool-kit, per tutti e
tre gli strumenti).
