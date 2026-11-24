-- RLS, grants and guards of the «visto sul diario» of a class's early exit (SUB-10, 0315): written
-- once and only cancelled, with a reason, never deleted. The school's choice is three columns of
-- schools, changed by the presidenza.
SELECT registro_enable_tenant_rls('class_exit_paper_vistos'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON class_exit_paper_vistos TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON class_exit_paper_vistos TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON class_exit_paper_vistos FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (class_exit_visto_required, class_exit_visto_channel, class_exit_without_visto) ON schools TO registro_app;
