-- DEL-2: the app rewrites the attendance at the meeting (until the minutes are approved, the
-- trigger of 0062 still guards it): the two new columns join the ones it already updates.
-- No new table and no RLS change: meeting_attendance already has RLS, SELECT and INSERT (0062).
GRANT UPDATE (left_before_agenda_item_id, arrived_at_agenda_item_id) ON meeting_attendance TO registro_app;
