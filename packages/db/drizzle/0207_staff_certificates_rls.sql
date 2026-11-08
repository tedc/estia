-- RLS, grants and guards for the certificates of the personnel (0206, PERS-11): issued once,
-- then only cancelled with a reason. The school's choices are a column of schools, changed by
-- the presidenza. staff_requests keeps its grants: issuing a certificate answers a `certificate`
-- request with status, decided_by, decided_at and decision_protocol_entry_id (0083).
SELECT registro_enable_tenant_rls('staff_certificates'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_certificates TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON staff_certificates TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_certificates FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (staff_certificate_policy) ON schools TO registro_app;
