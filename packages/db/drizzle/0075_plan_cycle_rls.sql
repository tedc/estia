-- RLS, grants and guards for plan approvals, family signatures and PFI tutors (0074).
SELECT registro_enable_tenant_rls('student_plan_approvals'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('student_plan_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('pfi_tutors'::regclass);--> statement-breakpoint

-- Approvals and tutor appointments are acts: added, and annulled once with a reason.
GRANT SELECT, INSERT ON student_plan_approvals, pfi_tutors TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON student_plan_approvals, pfi_tutors TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_plan_approvals FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON pfi_tutors FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- A signature is given once: never changed, never removed.
GRANT SELECT, INSERT ON student_plan_signatures TO registro_app;--> statement-breakpoint

-- The school's own deadlines for PEI, PDP and PFI.
GRANT UPDATE (pei_initial_due_on, pei_interim_due_on, pei_final_due_on, pdp_initial_due_on,
  pfi_initial_due_on, pfi_final_due_on) ON schools TO registro_app;
