-- RLS and grants for the data of the timetable generator (0134): plans changed in place while the
-- timetable is prepared (every change is in audit_log), never deleted.
SELECT registro_enable_tenant_rls('timetable_settings'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('teaching_loads'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('teacher_timetable_terms'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON timetable_settings, teaching_loads, teacher_timetable_terms TO registro_app;--> statement-breakpoint
GRANT UPDATE (days, morning_slots, afternoon_days, afternoon_slots, profile, accepts_wishes, weights, updated_by, updated_at) ON timetable_settings TO registro_app;--> statement-breakpoint
GRANT UPDATE (weekly_hours, block_size, max_per_day, room_ids, updated_by, updated_at) ON teaching_loads TO registro_app;--> statement-breakpoint
GRANT UPDATE (unavailable, max_per_day, free_day_among, start_from, end_by, wishes_sent_at, updated_by, updated_at) ON teacher_timetable_terms TO registro_app;
