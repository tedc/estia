-- PLAN-5: the presidenza chooses who signs the plans of a student of age. `role` of a signature
-- gets no update grant: a signature never changes.
GRANT UPDATE (adult_plan_signers) ON schools TO registro_app;--> statement-breakpoint
-- Signatures the student already took for their own PFI were recorded before `role` existed.
UPDATE student_plan_signatures sig SET role = 'self'
FROM student_plans p JOIN students st ON st.school_id = p.school_id AND st.id = p.student_id
WHERE p.school_id = sig.school_id AND p.id = sig.plan_id AND st.user_id = sig.user_id;
