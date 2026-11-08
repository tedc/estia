-- SCR-1: the council chair recalculates the proposals of an open scrutinio
-- (POST /scrutinies/:id/recompute, audited): the average follows the grades recorded or
-- cancelled after the opening, with the time of the recalculation. A closed scrutinio stays
-- frozen by guard_scrutiny_open (0018), which already fires on every UPDATE of scrutiny_grades.
GRANT UPDATE (average, recomputed_at) ON scrutiny_grades TO registro_app;--> statement-breakpoint
-- The school's choice: a proposal a teacher changed by hand stays (default) or is replaced.
GRANT UPDATE (scrutiny_recompute_keeps_edited) ON schools TO registro_app;
