ALTER TYPE "public"."notification_kind" ADD VALUE 'substitution';--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "seen_at" timestamp with time zone;
--> statement-breakpoint
-- Only the acknowledgement changes, once (the API sets it only while it is null).
GRANT UPDATE (seen_at) ON substitutions TO registro_app;
