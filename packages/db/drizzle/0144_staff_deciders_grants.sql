-- Grants for who decides the requests of the personnel (0143, CONF-1). No new table: schools
-- already has its RLS. The staff_requests check (0143) only widens to 'vice_principal', so every
-- existing row still satisfies it. Only the principal changes these columns (the API checks it).
GRANT UPDATE (staff_ata_decider, staff_teacher_decider, staff_dsga_roles) ON schools TO registro_app;
