CREATE TYPE "public"."enrollment_end_reason" AS ENUM('transferred', 'withdrawn', 'class_change', 'year_end', 'other');--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "end_reason" "enrollment_end_reason";--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "end_note" text;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "destination" text;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_end_check" CHECK ("enrollments"."ends_on" is null or "enrollments"."ends_on" >= "enrollments"."starts_on");