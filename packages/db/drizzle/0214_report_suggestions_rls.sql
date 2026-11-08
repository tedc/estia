-- What a line pays from the register is a setting of the line, changed in place (audit_log keeps
-- before and after); the rounding of proposed reports is a column of schools. No new table: RLS
-- of compensation_lines and schools stays as it is. SELECT and INSERT on compensation_lines are
-- already granted (0126).
GRANT UPDATE (report_sources) ON compensation_lines TO registro_app;--> statement-breakpoint
GRANT UPDATE (report_hour_rounding) ON schools TO registro_app;
