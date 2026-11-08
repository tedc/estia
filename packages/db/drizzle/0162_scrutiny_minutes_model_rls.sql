-- The school's model of the minutes of a scrutinio (CONF-10): changed by the presidenza
-- (POST /school/scrutiny-minutes-settings), every change in audit_log; empty = the register's.
GRANT UPDATE (scrutiny_minutes_template, scrutiny_minutes_labels) ON schools TO registro_app;
