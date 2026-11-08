-- Custom SQL migration file, put your code below! --
-- The API writes the albo days by kind only through SchoolSettingsService (group ALBO, CONF-7).
GRANT UPDATE (albo_publication_days) ON schools TO registro_app;
