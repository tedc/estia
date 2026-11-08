-- SCR-2: the judgement of religion or of the alternative activity, written while the scrutinio is
-- open (guard_scrutiny_open of 0018 freezes it), every change in audit_log.
GRANT UPDATE (religion_kind, religion_judgement) ON scrutiny_students TO registro_app;--> statement-breakpoint
-- The school's scale of the judgements (POST /school/religion-judgement-settings, presidenza);
-- null = the register's suggestion.
GRANT UPDATE (religion_judgement_scale) ON schools TO registro_app;
