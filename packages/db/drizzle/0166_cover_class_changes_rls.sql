-- The school's choices for the hours without a substitute (SUB-6), changed by the presidenza.
GRANT UPDATE (cover_anticipations, cover_late_entries, cover_early_exits, cover_notify_families) ON schools TO registro_app;--> statement-breakpoint
-- The notice that holds for a class's late entries or early exits of the day moves to the change
-- that still stands when the outermost one is taken back (SUB-6): a link, not the act itself.
GRANT UPDATE (notice_id) ON class_events TO registro_app;
