-- RLS, grants and guards for PEI, PDP, PFI and PFP signed on paper (HYB-6): a paper record is
-- written once and only cancelled, with a reason; a signature in the register is cancelled the
-- same way, never deleted. The school's choice is five columns of schools.
SELECT registro_enable_tenant_rls('student_plan_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_plan_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_plan_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_plan_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_plan_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_plan_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (plan_signature_pei, plan_signature_pdp, plan_signature_pfi, plan_signature_pfp, plan_signature_quorum) ON schools TO registro_app;
