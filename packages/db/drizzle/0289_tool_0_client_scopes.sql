-- (TOOL-0, renumbered from 0286 to 0289 when the tools were integrated: main already had 0286-0288.)
-- TOOL-0: the scopes of the tools «Supplenze» and «Orario» join those of «Verifica» (only wider).
ALTER TABLE "api_clients" DROP CONSTRAINT "api_clients_scopes_check";--> statement-breakpoint
ALTER TABLE "api_clients" ADD CONSTRAINT "api_clients_scopes_check" CHECK (cardinality("api_clients"."scopes") > 0 and "api_clients"."scopes" <@ '{assessments.read,grade_proposals.write,substitutions.read,substitution_proposals.write,timetable.read,timetable_proposals.write}'::text[]);