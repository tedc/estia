# Modello dei dati

> **PROPOSTA da approvare** (fase 1). Oggi esistono solo `schools` e `audit_log`.
> Riferimento per le regole: giua@school (stesso dominio, licenza AGPL).

## Struttura della scuola

| Entità             | Prefisso | Cosa rappresenta                                                     |
|--------------------|----------|----------------------------------------------------------------------|
| Scuola             | `sch`    | l'istituto (il tenant), con codice meccanografico                    |
| Sede               | `plx`    | plesso o sede dell'istituto (un istituto può averne più d'una)       |
| Anno scolastico    | `yr`     | 1/9–31/8, con i **periodi** (trimestre, quadrimestre, pentamestre)   |
| Indirizzo          | `crs`    | es. «Enogastronomia e ospitalità alberghiera – Accoglienza turistica» |
| Classe             | `cls`    | anno (1–5) + sezione + indirizzo + sede, **per anno scolastico**     |
| Materia            | `sbj`    | con il codice ministeriale quando serve per pagelle e flussi         |
| Cattedra           | `tch`    | docente × classe × materia × anno; tipo: curricolare, ITP in compresenza, sostegno |

## Persone e ruoli

| Entità             | Prefisso | Cosa rappresenta                                                     |
|--------------------|----------|----------------------------------------------------------------------|
| Utente             | `usr`    | un'identità che accede (Google, Microsoft, poi SPID/CIE)             |
| Appartenenza       | `mbr`    | utente × scuola × ruolo; una persona può essere docente **e** genitore |
| Studente           | `stu`    | anagrafica dello studente (non è per forza un utente)                |
| Iscrizione         | `enr`    | studente × classe × anno, con date di ingresso e uscita (trasferimenti) |
| Tutela             | `gdn`    | genitore/tutore × studente, con permessi; studente maggiorenne gestisce da sé |

Ruoli iniziali: dirigente, staff di presidenza, docente, coordinatore di classe, segreteria,
genitore, studente. I permessi derivano da ruolo **e** relazione (un docente vede le classi delle
sue cattedre, un genitore i propri figli).

> Nota: il prefisso `grd` è già usato per i voti (`packages/domain/src/ids.ts`); per la tutela
> si propone `gdn`.

## Registro

| Entità             | Prefisso | Cosa rappresenta                                                     |
|--------------------|----------|----------------------------------------------------------------------|
| Ora di lezione     | `lsn`    | data, ora, classe, materia; firma del docente, argomento, compiti    |
| Voto               | `grd`    | studente, materia, docente, data, tipo (scritto, orale, pratico), valore scritto e numerico, peso, visibilità alle famiglie |
| Evento di presenza | `abs`    | assenza giornaliera, assenza oraria, ritardo, uscita anticipata      |
| Giustificazione    | `jst`    | di genitore o studente maggiorenne; motivo; eventuale deroga         |
| Nota               | `nte`    | disciplinare o didattica, individuale o di classe                    |
| Annullamento       | —        | su voti, eventi, firme e note: motivo, autore, data. **Mai cancellazioni** |

## Regole da rispettare

- **Validità dell'anno**: frequenza di almeno tre quarti dell'orario annuale personalizzato,
  salvo deroghe deliberate dal collegio (DPR 122/2009, art. 14, c. 7). Il calcolo usa le ore,
  non i giorni.
- **Valore di «+», «-», «½»** e pesi dei tipi di prova: parametri della scuola (già in
  `packages/domain/src/grades.ts`).
- **Conservazione**: da definire per ogni entità con il DPO della scuola pilota (registri e
  scrutini sono documenti con obblighi di conservazione).

## Domande aperte

1. Sedi: servono già nella fase 1 o bastano le classi?
2. Gruppi trasversali (articolazioni, religione/alternativa, lingue): nella fase 1 o dopo?
3. Il voto di comportamento e i giudizi vanno nella fase 2 o con gli scrutini (fase 5)?
