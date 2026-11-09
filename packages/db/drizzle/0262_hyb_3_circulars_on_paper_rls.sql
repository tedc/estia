-- RLS, grants and guards for circulars between paper and register (HYB-3): «firmato sul foglio»
-- is written once and only cancelled, with a reason; adhesions on paper are added like the
-- register's (communication_adhesions already has SELECT, INSERT only: recorded_by is covered).
-- The school's choice is two columns of schools.
SELECT registro_enable_tenant_rls('communication_paper_reads'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON communication_paper_reads TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON communication_paper_reads TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON communication_paper_reads FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (circular_acknowledgement, circular_adhesion) ON schools TO registro_app;
