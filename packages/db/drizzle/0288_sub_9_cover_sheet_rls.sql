-- RLS, grants and guards for the day's cover sheet of the ATA personnel (SUB-9, 0284). A link of
-- a plesso keeps only the hash of its code and is only cancelled (changing the code cancels it and
-- writes a new one); «classe vigilata da me» is an act, taken back with a reason, never deleted.
-- The school's choice is four columns of schools.
SELECT registro_enable_tenant_rls('cover_sheet_links'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON cover_sheet_links TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON cover_sheet_links TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON cover_sheet_links FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('cover_supervisions'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON cover_supervisions TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON cover_supervisions TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON cover_supervisions FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (cover_sheet_profiles, cover_sheet_scope, cover_sheet_supervision, cover_sheet_public_links) ON schools TO registro_app;
