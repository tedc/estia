-- Secret votes (DEL-1): the new columns of deliberations are written with the row (the table
-- already has GRANT SELECT, INSERT to registro_app, 0077) and never updated. Blank ballots in a
-- secret vote are a choice of the school's regulations, changed by the presidenza.
GRANT UPDATE (blank_ballots_rule) ON schools TO registro_app;
