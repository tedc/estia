-- RLS, grants and the no-overlap rule for resource bookings (0065).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['resources', 'resource_bookings']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON resources, resource_bookings TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON resources, resource_bookings TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON resources FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON resource_bookings FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Two standing bookings of the same resource never overlap ([start, end): touching is fine).
-- btree_gist is a trusted extension: the schema owner can create it.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE resource_bookings ADD CONSTRAINT resource_bookings_no_overlap
EXCLUDE USING gist (school_id WITH =, resource_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
WHERE (cancelled_at IS NULL);
