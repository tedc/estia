-- The presidenza chooses what of the organigram Amministrazione trasparente shows (ORG-2), only
-- through SchoolSettingsService (group PUBLIC_ORGANIGRAM).
GRANT UPDATE (public_organigram, public_organigram_leadership, public_organigram_kinds, public_organigram_section) ON schools TO registro_app;
