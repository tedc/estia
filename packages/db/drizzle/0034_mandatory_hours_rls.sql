-- RLS, grants and act protection for lesson tags and PCTO hours (0033). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['lesson_tags', 'pcto_activities']) AS t;--> statement-breakpoint

-- Tags are written with the lesson and never changed.
GRANT SELECT, INSERT ON lesson_tags, pcto_activities TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON pcto_activities TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON pcto_activities FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
