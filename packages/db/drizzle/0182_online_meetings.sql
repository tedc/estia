ALTER TABLE "meeting_slots" ADD COLUMN "online_url" text;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD COLUMN "scheduled_for" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_reminder_days" smallint DEFAULT 1;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_reminder_time" text DEFAULT '18:00' NOT NULL;--> statement-breakpoint
CREATE INDEX "notification_outbox_target_idx" ON "notification_outbox" USING btree ("target_id");--> statement-breakpoint
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_online_url_check" CHECK ("meeting_slots"."online_url" is null or ("meeting_slots"."online_url" ~ '^https://[^/@[:space:]]+' and length("meeting_slots"."online_url") <= 500));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_meeting_reminder_check" CHECK (("schools"."meeting_reminder_days" is null or "schools"."meeting_reminder_days" between 0 and 14) and "schools"."meeting_reminder_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');