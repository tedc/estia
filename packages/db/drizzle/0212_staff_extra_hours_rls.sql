-- PERS-14: what the register counts as extra hours of the teachers, changed by the presidenza
-- (audited). The extra hours are read from the acts (substitutions, signatures, hour bank,
-- support sessions): nothing new is written.
GRANT UPDATE (extra_hours_support_kinds, extra_hours_substitution_unit) ON schools TO registro_app;
