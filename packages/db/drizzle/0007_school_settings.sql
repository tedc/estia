ALTER TABLE "schools" ADD COLUMN "grade_plus_value" numeric(3, 2) DEFAULT '0.25' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "grade_minus_value" numeric(3, 2) DEFAULT '0.25' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "annual_minutes" integer;