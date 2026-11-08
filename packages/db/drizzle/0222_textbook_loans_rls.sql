-- RLS, grants and guards for books on loan (TXT-3, 0221): copies change only their state (at a
-- return) and leave the stock by cancellation; a request is decided once; a loan is returned once;
-- aids are only appended. Nothing is deleted. How the school lends is four columns of schools.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['textbook_copies', 'textbook_loan_requests', 'textbook_loans', 'textbook_aids']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON textbook_copies, textbook_loan_requests, textbook_loans, textbook_aids TO registro_app;--> statement-breakpoint
GRANT UPDATE (condition, cancelled_at, cancelled_by, cancellation_reason) ON textbook_copies TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, decision_note, decided_by, decided_at, cancelled_at, cancelled_by, cancellation_reason) ON textbook_loan_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (returned_on, condition_in, return_notes, returned_recorded_by, cancelled_at, cancelled_by, cancellation_reason) ON textbook_loans TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON textbook_aids TO registro_app;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['textbook_copies', 'textbook_loan_requests', 'textbook_loans', 'textbook_aids'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- A request is decided once; a decided one is not withdrawn.
CREATE FUNCTION registro_guard_loan_request_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'submitted' THEN
    RAISE EXCEPTION 'loan request already decided' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_loan_request_decision BEFORE UPDATE ON textbook_loan_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_loan_request_decision();--> statement-breakpoint

-- A loan comes back once: the return is not rewritten, a returned loan is not cancelled.
CREATE FUNCTION registro_guard_loan_return() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.returned_on IS NOT NULL THEN
    RAISE EXCEPTION 'loan already returned' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_loan_return BEFORE UPDATE ON textbook_loans
FOR EACH ROW EXECUTE FUNCTION registro_guard_loan_return();--> statement-breakpoint

GRANT UPDATE (textbook_loan_criteria, textbook_loan_isee_max_cents, textbook_loan_missing_isee, textbook_loan_return_by) ON schools TO registro_app;
