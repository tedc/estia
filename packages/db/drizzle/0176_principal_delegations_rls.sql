-- RLS, grants and guards for the principal's dated delegations (0175, PERS-5): given, then only
-- revoked by cancellation. The school's choice of who may receive one is a column of schools;
-- a decided request keeps the ground of the decision.
SELECT registro_enable_tenant_rls('principal_delegations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON principal_delegations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON principal_delegations TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON principal_delegations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (delegate_roles, delegation_protocol_required) ON schools TO registro_app;--> statement-breakpoint
GRANT UPDATE (decision_ground, decision_delegation_id) ON staff_requests TO registro_app;
