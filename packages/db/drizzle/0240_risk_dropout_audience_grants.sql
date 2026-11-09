-- Grants for who reads the dropout-risk signals (STAT-1, GDPR art. 35): changed by the
-- presidenza with the other risk thresholds (school.risk_settings in audit_log). No new table:
-- schools already has its RLS; only the column grant is new.
GRANT UPDATE (risk_dropout_audience) ON schools TO registro_app;
