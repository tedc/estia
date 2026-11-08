-- Custom SQL migration file, put your code below! --
-- The presidenza chooses which registers of deliberations the whole staff reads (CONF-8), only
-- through SchoolSettingsService (group DELIBERATIONS).
GRANT UPDATE (public_register_body_kinds) ON schools TO registro_app;--> statement-breakpoint
-- Never the register of a GLO: its acts are about the disability of one student (GDPR art. 9).
ALTER TABLE schools ADD CONSTRAINT schools_public_register_no_glo CHECK (NOT ('glo' = ANY (public_register_body_kinds)));
