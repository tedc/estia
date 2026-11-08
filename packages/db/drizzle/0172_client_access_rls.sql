-- RLS and grants for external tools and grade proposals (PRV-2). A tool is renamed or archived,
-- never deleted; a grant is exchanged once and revoked, never rewritten; a proposal is confirmed
-- once (it becomes a grade) or discarded with a reason, never deleted or edited.
SELECT registro_enable_tenant_rls('api_clients'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('client_grants'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('grade_proposals'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON api_clients, client_grants, grade_proposals TO registro_app;--> statement-breakpoint
GRANT UPDATE (name, redirect_uris, scopes, archived_at) ON api_clients TO registro_app;--> statement-breakpoint
GRANT UPDATE (used_at, token_hash, token_expires_at, last_used_at, revoked_at, revoked_by) ON client_grants TO registro_app;--> statement-breakpoint
GRANT UPDATE (grade_id, confirmed_at, confirmed_by, cancelled_at, cancelled_by, cancellation_reason) ON grade_proposals TO registro_app;--> statement-breakpoint
GRANT UPDATE (client_token_minutes, client_keep_points) ON schools TO registro_app;--> statement-breakpoint
-- A discard happens once, with author and reason (the trigger of 0003).
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON grade_proposals
FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- A confirmation happens once: a proposal that is a grade does not change.
CREATE FUNCTION registro_guard_proposal_confirmation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'grade proposal already confirmed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_confirmation BEFORE UPDATE OF grade_id, confirmed_at, confirmed_by ON grade_proposals
FOR EACH ROW EXECUTE FUNCTION registro_guard_proposal_confirmation();
