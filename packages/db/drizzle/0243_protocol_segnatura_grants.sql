-- The codes of the segnatura di protocollo (PROT-7): written by the principal and the DSGA
-- (POST /school/protocol-segnatura-settings), every change in audit_log. The segnatura_* columns
-- of protocol_entries get no UPDATE: an entry never changes (DPR 445/2000, art. 53).
GRANT UPDATE (protocol_ipa_code, protocol_aoo_code, protocol_register_code) ON schools TO registro_app;
