-- RLS, grants and act protection for forms and consents (0047).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['consent_forms', 'consent_requests', 'consent_responses']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON consent_forms, consent_requests, consent_responses TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON consent_forms, consent_responses TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON consent_forms FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON consent_responses FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
