-- RLS, grants and act protection for substitutions and homework (0021). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['substitutions', 'homework_assignments']) AS t;--> statement-breakpoint

-- Acts: inserted, read, cancelled once with author and reason. No DELETE, no edit.
GRANT SELECT, INSERT ON substitutions, homework_assignments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON substitutions, homework_assignments TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['substitutions', 'homework_assignments'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;
