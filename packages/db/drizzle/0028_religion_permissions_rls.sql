-- RLS, grants and act protection for religion choices, exemptions and standing permissions
-- (0027). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['religion_choices', 'exemptions', 'standing_permissions']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON religion_choices, exemptions, standing_permissions TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON religion_choices, exemptions, standing_permissions TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['religion_choices', 'exemptions', 'standing_permissions'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;
