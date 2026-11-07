CREATE TYPE "public"."availability_kind" AS ENUM('disposal', 'enhancement', 'project', 'support_disposal');--> statement-breakpoint
ALTER TABLE "staff_availability" ADD COLUMN "kind" "availability_kind" DEFAULT 'disposal' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD COLUMN "note" text;