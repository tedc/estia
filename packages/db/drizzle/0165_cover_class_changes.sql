CREATE TYPE "public"."substitution_kind" AS ENUM('cover', 'anticipation');--> statement-breakpoint
ALTER TYPE "public"."class_event_kind" ADD VALUE 'late_entry';--> statement-breakpoint
ALTER TYPE "public"."class_event_kind" ADD VALUE 'early_exit';--> statement-breakpoint
ALTER TABLE "class_events" ADD COLUMN "notice_id" text;--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "kind" "substitution_kind" DEFAULT 'cover' NOT NULL;--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "moved_slot" smallint;--> statement-breakpoint
ALTER TABLE "substitutions" ADD COLUMN "class_event_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_anticipations" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_late_entries" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_early_exits" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_notify_families" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "class_events" ADD CONSTRAINT "class_events_notice_fk" FOREIGN KEY ("school_id","notice_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_class_event_fk" FOREIGN KEY ("school_id","class_event_id") REFERENCES "public"."class_events"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_anticipation_check" CHECK (("substitutions"."kind" = 'anticipation') = ("substitutions"."moved_slot" is not null and "substitutions"."class_event_id" is not null) and ("substitutions"."moved_slot" is null or "substitutions"."moved_slot" between "substitutions"."slot" + 1 and 12));