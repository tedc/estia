-- RLS and grants for the general meeting afternoons (MEE-2, 0180): an afternoon is written once
-- and never changed nor deleted (its slots are cancelled one by one, as before). meeting_slots
-- keeps its grants: INSERT already covers meeting_day_id, and the column is never updated. The
-- school's number of blocks per teacher is a column of schools, changed by the presidenza.
SELECT registro_enable_tenant_rls('meeting_days'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_days TO registro_app;--> statement-breakpoint
GRANT UPDATE (meeting_day_blocks_per_teacher) ON schools TO registro_app;
