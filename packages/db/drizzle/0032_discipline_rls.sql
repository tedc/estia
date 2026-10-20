-- RLS, grants and act protection for disciplinary measures (0031). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['disciplinary_measures', 'disciplinary_measure_notes']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON disciplinary_measures, disciplinary_measure_notes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON disciplinary_measures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON disciplinary_measures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
