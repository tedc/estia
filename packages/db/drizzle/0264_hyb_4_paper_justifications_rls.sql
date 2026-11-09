-- HYB-4: no new table, so no new RLS (justifications and schools have it already). The existing
-- table-level SELECT and INSERT on justifications cover the new columns; on purpose no UPDATE on
-- them: channel, paper and signer are not rewritten, a mistake is cancelled and written again.
-- The school's choice is changed by the presidenza through the API.
GRANT UPDATE ("justification_channel") ON schools TO registro_app;
