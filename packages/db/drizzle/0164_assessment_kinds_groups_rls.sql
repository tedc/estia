-- REG-6: the kinds of assessment that count in the limits are a choice of the school,
-- changed by the presidenza (POST /school/assessment-settings, audited).
-- No UPDATE on assessments.study_group_id: a saved assessment is never rewritten.
GRANT UPDATE (counted_assessment_kinds) ON schools TO registro_app;
