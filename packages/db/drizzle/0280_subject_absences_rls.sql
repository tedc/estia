-- Grants for how the absences in the lessons of a subject count (0279, REG-9): changed by the
-- presidenza (school.subject_absence_settings in audit_log). No new table: schools already has
-- its RLS; only the column grants are new.
GRANT UPDATE (subject_absence_whole_from_minutes, subject_absence_short_counts, report_card_subject_absences) ON schools TO registro_app;
