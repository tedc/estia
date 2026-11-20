# DOC-16 — Il catalogo dei modelli della scuola al posto della «modulistica»

- Priorità: P1
- Area: Documenti › Catalogo
- Livello: media
- Chi: —
- File: la pagina dei documenti `apps/web/src/app/(app)/documenti/page.tsx`, le pagine della segreteria in
  `apps/web/src/app/(app)/segreteria`, i moduli delle famiglie in `apps/web/src/app/(app)/segreteria/moduli`,
  i controlli accessibili in `apps/web/src/components`
- Esempio: i moduli delle famiglie con versioni e scadenza (`apps/web/src/components/family-forms.tsx`)
- Controllo: e2e della webapp (creare, cambiare, ritirare un modello; anteprima) con `expectAccessible`, poi
  `pnpm check`

Deciso dall'umano il 20/11: i documenti non si scaricano più dalla «modulistica docenti» del sito. Serve una
schermata dove la scuola tiene i suoi modelli e un docente trova cosa deve compilare.

Fatto quando:

1. **Per la segreteria e la presidenza**: elenco dei modelli con ambito, ordini, stato; creare un modello da zero,
   da un modello iniziale (DOC-18) o da un .docx (DOC-17); cambiare (nasce una versione nuova); ritirare con
   motivo.
2. **Editor del modello** semplice: sezioni, campi con tipo, obbligatorio, fonte dei dati scelta da un elenco
   (DOC-2), anteprima con dati di esempio inventati. Tutto con tastiera, WCAG 2.1 AA.
3. **Per il docente**: «Da compilare» con le campagne aperte che lo riguardano e la scadenza, «Compilati» con lo
   stato; da qui si apre il documento precompilato.
4. **Copia dall'anno scorso** dei modelli e delle campagne.
5. I moduli delle famiglie restano dove sono: questa schermata li richiama, non li duplica.
