ALTER TYPE "public"."notification_kind" ADD VALUE 'staff_request';--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_principal_told_of_delegated" boolean DEFAULT false NOT NULL;