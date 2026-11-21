# TOOL-52 — «Supplenze» dentro il registro: il cruscotto del registro o lo strumento con la sessione?

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: dentro il registro
- Livello: umano
- Chi: — (serve una decisione dell'umano)
- File: il cruscotto del registro `apps/web/src/app/(app)/segreteria/supplenze/page.tsx` e
  `apps/web/src/app/(app)/supplenze-oggi/page.tsx`, la pagina «Strumenti» `apps/web/src/app/(app)/strumenti/page.tsx`
  (TOOL-3), lo strumento `apps/supplenze/src/app/workspace.tsx`, `apps/supplenze/src/app/setup.tsx`,
  `apps/supplenze/src/app/dashboard.tsx`, `apps/supplenze/src/app/register-cover.ts`,
  `apps/supplenze/src/app/sheets.tsx`, `apps/supplenze/src/school.ts`, `apps/supplenze/src/work.ts`,
  `apps/supplenze/src/day.ts`; il modello con la sessione di «Verifica» `apps/verifica/src/register-gateway.ts`
- Esempio: «Verifica» dentro il registro (`sessionGateway`, TOOL-49); `TOOL_KINDS` in
  `packages/domain/src/client-access.ts`
- Controllo: la decisione in `docs/decisions.md`; poi le schede che ne vengono

Dalla decisione 2026-11-21: «teachers-table importa gli orari solo in caso di repo separata. Se vogliamo usarla
nel registro deve essere integrata.» Dentro il registro i dati sono quelli del registro e le supplenze sono atti
del registro (nomine, assenze, `audit_log`). Resta da scegliere come si presenta «Supplenze» a chi è dentro.

**Che cosa dello strumento non serve dentro il registro**, in tutte e due le strade: l'impostazione e gli
import (`setup.tsx`, `school.ts`: CSV, JSON della scuola, poi PDF e griglia di TOOL-36..TOOL-38); il salvataggio
(`work.ts` come file, la copia nel browser, il `SavePanel` con il Drive); il collegamento OAuth e la lettura in
sola lettura `register-cover.ts` con «Nomina nel registro»; i fogli `sheets.tsx`, che nel registro sono il
foglio firme e il foglio dei collaboratori (SUB-9); la cifratura (TOOL-46) e il calendario condiviso (TOOL-47).

**Strada (a), consigliata: il cruscotto del registro è «Supplenze» dentro il registro.** Le funzioni del
vecchio strumento entrano in `/segreteria/supplenze` e `/supplenze-oggi` (TOOL-40..TOOL-45, dal motore del
dominio), e `apps/supplenze` resta lo strumento da solo (e collegato da fuori). La pagina «Strumenti» (TOOL-3)
mostra «Supplenze» come voce che apre il cruscotto del registro per chi ha la capacità (presidenza), e il link
al sito separato solo per chi lo usa fuori. Un solo schermo per lo stesso lavoro, nessuna copia dell'interfaccia;
il costo è che lo stesso gesto si scrive due volte (web e strumento), con lo stesso motore sotto (TOOL-12).

**Strada (b): lo strumento dentro il registro con la sessione, come «Verifica».** `apps/supplenze` costruito con
l'indirizzo della sessione legge il cruscotto con le rotte del registro e scrive assenze e nomine con quelle
rotte (`POST /staff-absences`, `POST /substitutions`), senza setup né file; il cruscotto della web resta per la
segreteria o si toglie. Un'interfaccia sola per i due modi, ma due cruscotti dentro il registro finché la web
non si toglie, e una pagina fuori dalla web (tema, menu, accessibilità da tenere allineati).

Fatto quando: la scelta è in `docs/decisions.md`, la scheda TOOL-3 dice che cosa mostra «Strumenti» per
«Supplenze», e c'è una scheda per il lavoro che ne viene (con (a): le parti di `apps/supplenze` che servono solo
da solo sono segnate così nel suo `apps/supplenze/AGENTS.md`).
