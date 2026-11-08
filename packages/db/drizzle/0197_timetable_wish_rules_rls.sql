-- The school's rules for the teachers' wishes (0196): changed in place with the week of the
-- generator (every change is in audit_log). The table already has RLS (0135); the teachers write
-- their own wishes through the columns already granted (free_day_among, start_from, end_by,
-- wishes_sent_at, updated_by, updated_at).
GRANT UPDATE (wishes_deadline, wish_kinds, wishes_min_free_days) ON timetable_settings TO registro_app;
