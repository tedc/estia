-- RLS, grants and guards for the contracts of the personnel (0114): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('staff_contracts'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_contracts TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON staff_contracts TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_contracts FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
