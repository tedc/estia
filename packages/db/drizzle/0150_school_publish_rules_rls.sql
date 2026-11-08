-- CONF-4: who may publish communications to each scope besides the administration. Columns on
-- `schools`, which already has its RLS policy and is read whole by registro_app (as are
-- staff_assignments): only the presidenza changes them, through the app, audited.
GRANT UPDATE (publish_school_rule, publish_campus_rule, publish_class_rule, publish_people_rule) ON schools TO registro_app;
