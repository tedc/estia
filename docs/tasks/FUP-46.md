# FUP-46 — Certificati del personale: annullamento completo

- Priorità: P2
- Area: Personale (PERS-11)
- Livello: media
- Chi: —
- File: `apps/api/src/staff-records/staff-certificates.service.ts`, `apps/api/src/staff-records/certificate-pdf.ts`, `apps/api/src/protocol/protocol.service.ts`, `apps/api/src/school-settings/criteria.ts` (`STAFF_CERTIFICATES`)
- Esempio: l'annullamento di una registrazione in `apps/api/src/protocol/protocol.service.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Annullare un certificato annulla anche la registrazione di protocollo, con lo stesso motivo. Il PDF di un certificato annullato si scarica con la scritta «annullato». L'impronta del documento sta su `protocol_entries.document_sha256`. Una voce di `STAFF_CERTIFICATES` sceglie se emettere richiede anche `protocol.register` (all'inizio no).

Aperto da PERS-11 (8/11).
