-- Requests of the personnel between paper and register (HYB-9, 0273): no new table, so no new
-- RLS (staff_requests has it since 0083). The insert grant on the table covers the new columns;
-- the decision writes three more, and the school's choice is two columns of schools.
GRANT UPDATE (decision_channel, decided_on, decision_recorded_by) ON staff_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (staff_request_submission, staff_request_decision) ON schools TO registro_app;
