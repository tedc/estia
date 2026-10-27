# PERS-10 — Messe a disposizione (MAD) da un modulo pubblico

- Priorità: P2
- Area: Segreteria digitale › Personale
- Livello: difficile (modulo pubblico senza accesso, dati personali, antispam)
- Chi: —
- File: il modulo `staff-hiring` (dopo PERS-9); pagina pubblica `apps/web/src/app/scuole/[codice]/mad/page.tsx`
- Esempio: le pagine pubbliche `apps/web/src/app/scuole/[codice]/albo` e il loro endpoint senza accesso
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: chi vuole dare la disponibilità compila un modulo pubblico (dati, classi di
  concorso o profilo, titoli, curriculum allegato), conferma l'email, riceve il numero di protocollo;
  la segreteria cerca le MAD per classe di concorso quando la graduatoria è esaurita e le convoca come
  in PERS-9; informativa privacy e conservazione per un periodo deciso dalla scuola

Da verificare: periodo di conservazione delle MAD e campi obbligatori (con il DPO).
