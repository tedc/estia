-- Grants for the share of the allowed absences from which a student is «near the limit»
-- (0145, CONF-2): changed by the presidenza with the other risk thresholds (school.risk_settings
-- in audit_log). No new table: schools already has its RLS; only the column grant is new.
GRANT UPDATE (attendance_warning_share) ON schools TO registro_app;
