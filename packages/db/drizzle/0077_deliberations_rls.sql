-- RLS, grants and guards for deliberations and their links (0076).
SELECT registro_enable_tenant_rls('deliberations'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('deliberation_links'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON deliberations TO registro_app;--> statement-breakpoint
-- A deliberation is not changed: it is only annulled, with a reason.
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON deliberations TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON deliberations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- A link is written with the act it authorises, and never changed.
GRANT SELECT, INSERT ON deliberation_links TO registro_app;--> statement-breakpoint
-- The adoption cites the deliberation with the decision, once (guard_adoption_decision).
GRANT UPDATE (decision_deliberation_id) ON textbook_adoptions TO registro_app;--> statement-breakpoint
-- The limits on assessments, changed by the presidenza citing a deliberation.
GRANT UPDATE (max_assessments_per_day, max_assessments_per_week) ON schools TO registro_app;
