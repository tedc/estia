ALTER TABLE "body_members" ADD COLUMN "qualification" text;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD COLUMN "qualification" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "adult_plan_signers" text DEFAULT 'student_and_guardians' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "role" text DEFAULT 'guardian' NOT NULL;--> statement-breakpoint
ALTER TABLE "body_members" ADD CONSTRAINT "body_members_qualification_check" CHECK ("body_members"."qualification" is null or btrim("body_members"."qualification") <> '');--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD CONSTRAINT "student_plan_signatures_role_check" CHECK ("student_plan_signatures"."role" in ('guardian', 'self'));