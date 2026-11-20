# SEC-18 — File: archivi Office veri, storage fuori dal repository

- Priorità: P2
- Area: Sicurezza › File
- Livello: media
- Chi: —
- File: il riconoscimento dei tipi `packages/domain/src/files.ts` (righe 37-40), lo storage locale
  `apps/api/src/storage/local.ts` e `STORAGE_LOCAL_DIR` in `apps/api/src/config.ts` (riga 27), lo storage S3
  `apps/api/src/storage/s3.ts`, `.gitignore` (righe 18-19), lo scaricamento degli allegati
  `apps/api/src/attachments/attachments.service.ts`
- Esempio: il riconoscimento dai primi byte già fatto per PDF e immagini in `packages/domain/src/files.ts`
- Controllo: test unitari del dominio (uno ZIP qualsiasi chiamato `.docx` è rifiutato, un docx vero passa,
  un odt vero passa), e2e dello scaricamento con sha256 alterato (500 e riga nel log), `git ls-files
  apps/web/storage` vuoto, poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B19, B20, I5).
Qualsiasi archivio ZIP passa per docx, xlsx, odt o ods guardando solo l'estensione: il filtro dei tipi
non vale per gli archivi e resta solo l'antivirus. La cartella dello storage locale dipende dalla
cartella di lavoro e 14 file di prova inventati sono finiti in `apps/web/storage`: con dati veri
finirebbero nel repository pubblico. Lo scaricamento non confronta lo sha256 salvato.

Fatto quando:

1. Per uno ZIP si legge la directory centrale: per OOXML [Content_Types].xml e la parte principale
   giusta (word/document.xml per docx, xl/workbook.xml per xlsx); per ODF la prima voce `mimetype`
   del tipo atteso.
   Le macro (`vbaProject.bin`) e gli archivi annidati sono rifiutati.
2. `.gitignore` ignora `**/storage/` tenendo `apps/api/src/storage/`; i file in `apps/web/storage` escono
   dal repository; `STORAGE_LOCAL_DIR` si risolve rispetto al pacchetto dell'API.
3. Lo scaricamento confronta lo sha256 e, se non torna, risponde 500 e lo scrive nel log.
