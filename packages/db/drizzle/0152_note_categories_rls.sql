-- RLS and grants for the school's own categories of note (0151): label, choices and order
-- changed in place (every change is in audit_log), archived, never deleted. The base kind is
-- not updatable: notes already written keep their kind. notes.category_id is written once, on
-- INSERT (the table-level INSERT grant of 0003 covers the new column); no UPDATE on it.
SELECT registro_enable_tenant_rls('note_categories'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON note_categories TO registro_app;--> statement-breakpoint
GRANT UPDATE (label, counts_for_risk, visible_to_family, position, archived_at) ON note_categories TO registro_app;
