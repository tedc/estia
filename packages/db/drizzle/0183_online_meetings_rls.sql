-- MEE-3: the school's reminder of a booked meeting, changed by the presidenza (audited). The link
-- of an online slot and the moment of a reminder are written once, never updated. A dropped
-- reminder uses the UPDATE (status, last_error) on notification_outbox granted in 0056.
GRANT UPDATE (meeting_reminder_days, meeting_reminder_time) ON schools TO registro_app;
