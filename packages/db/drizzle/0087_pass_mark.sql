ALTER TABLE "schools" ADD COLUMN "pass_mark" numeric(4, 2) DEFAULT '6' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_pass_mark_check" CHECK ("schools"."pass_mark" between 1 and 10);--> statement-breakpoint
-- The presidenza sets it from the API (POST /school/grade-settings).
GRANT UPDATE (pass_mark) ON schools TO registro_app;
