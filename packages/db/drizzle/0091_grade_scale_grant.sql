-- The presidenza sets what «+» and «-» are worth (POST /school/grade-scale-settings): grades
-- already given keep the value they were stored with.
GRANT UPDATE (grade_plus_value, grade_minus_value) ON schools TO registro_app;
