-- RLS and grants for guardianship settings and pickup delegations (0045).
SELECT registro_enable_tenant_rls('pickup_delegations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON pickup_delegations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON pickup_delegations TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON pickup_delegations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- The school decides what the guardians of a student of age see (school settings).
GRANT UPDATE (adult_guardian_access, adult_guardians_can_justify) ON schools TO registro_app;
