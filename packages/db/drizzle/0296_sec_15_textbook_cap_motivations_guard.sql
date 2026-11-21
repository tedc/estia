-- SEC-15: the motivated deliberations of the textbook caps (0218) had the cancellation columns
-- and the grant to update them, but not the guard every other act has: a cancellation could be
-- removed or rewritten in the database. Only a trigger; no data changes.
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON textbook_cap_motivations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
