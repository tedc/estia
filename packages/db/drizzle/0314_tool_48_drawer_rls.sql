-- RLS, grants and guards of the teacher's drawer (TOOL-48, 0313). Besides the school, a second
-- RESTRICTIVE policy: a row is seen and written only by its owner, the user the API names in
-- `app.user_id` for the transaction (packages/db/src/drawer-owner.ts). Not set = nothing seen.
-- Versions are only added; an item is withdrawn once with author and reason, never deleted.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['drawer_items', 'drawer_versions', 'drawer_given_papers']) AS t;--> statement-breakpoint
CREATE POLICY drawer_owner ON drawer_items AS RESTRICTIVE FOR ALL TO registro_app
  USING (owner_id = current_setting('app.user_id', true))
  WITH CHECK (owner_id = current_setting('app.user_id', true));--> statement-breakpoint
-- The subquery reads drawer_items under its own policies: only the owner's items exist there.
CREATE POLICY drawer_owner ON drawer_versions AS RESTRICTIVE FOR ALL TO registro_app
  USING (EXISTS (SELECT 1 FROM drawer_items i
    WHERE i.school_id = drawer_versions.school_id AND i.id = drawer_versions.item_id))
  WITH CHECK (EXISTS (SELECT 1 FROM drawer_items i
    WHERE i.school_id = drawer_versions.school_id AND i.id = drawer_versions.item_id));--> statement-breakpoint
CREATE POLICY drawer_owner ON drawer_given_papers AS RESTRICTIVE FOR ALL TO registro_app
  USING (EXISTS (SELECT 1 FROM drawer_items i
    WHERE i.school_id = drawer_given_papers.school_id AND i.id = drawer_given_papers.item_id))
  WITH CHECK (EXISTS (SELECT 1 FROM drawer_items i
    WHERE i.school_id = drawer_given_papers.school_id AND i.id = drawer_given_papers.item_id));--> statement-breakpoint
GRANT SELECT, INSERT ON drawer_items, drawer_versions, drawer_given_papers TO registro_app;--> statement-breakpoint
-- The description of an item changes (title, folder, class, topics, template); its content never.
GRANT UPDATE (title, folder, class_group_id, class_level, topics, is_template,
  cancelled_at, cancelled_by, cancellation_reason) ON drawer_items TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON drawer_items FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- A withdrawn item stays as it was: no new description.
CREATE FUNCTION registro_guard_drawer_item() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'drawer item withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_drawer_item BEFORE UPDATE OF title, folder, class_group_id, class_level,
  topics, is_template ON drawer_items
FOR EACH ROW EXECUTE FUNCTION registro_guard_drawer_item();--> statement-breakpoint

-- A withdrawn item takes no new version and is not given as a paper. FOR SHARE locks the item, so
-- a withdrawal running at the same time either waits or is seen here (like 0285).
CREATE FUNCTION registro_guard_drawer_child() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE withdrawn timestamptz;
BEGIN
  SELECT cancelled_at INTO withdrawn FROM drawer_items
  WHERE school_id = NEW.school_id AND id = NEW.item_id
  FOR SHARE;
  IF withdrawn IS NOT NULL THEN
    RAISE EXCEPTION 'drawer item withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_drawer_version BEFORE INSERT ON drawer_versions
FOR EACH ROW EXECUTE FUNCTION registro_guard_drawer_child();--> statement-breakpoint
CREATE TRIGGER guard_drawer_given_paper BEFORE INSERT ON drawer_given_papers
FOR EACH ROW EXECUTE FUNCTION registro_guard_drawer_child();
