-- RLS and grants for the judgements of everyday tests (ORD-8, 0311). An act of the register like
-- grades: insert, read and cancel once with author and reason; no DELETE, no UPDATE of the content.
SELECT registro_enable_tenant_rls('grade_judgements'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON grade_judgements TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON grade_judgements TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
  ON grade_judgements FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- The new values of school_level_rules (0311) are written again like the others of ORD-3.
GRANT UPDATE (daily_evaluation, daily_judgement_scale, family_daily_judgements)
  ON school_level_rules TO registro_app;
