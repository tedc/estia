-- Grant for the school's choice of extra companions on a trip for participants with a
-- disability (0153): null = none added automatically (C.M. 291/1992 art. 8.2 asks for a
-- qualified companion, not a fixed ratio); default 1 keeps the behaviour of before.
-- The presidenza sets it (POST /school/organisation-settings). schools already has its RLS.
GRANT UPDATE (trip_disability_companion_ratio) ON schools TO registro_app;
