CREATE TYPE "public"."attendance_authorisation" AS ENUM('teacher', 'admin', 'guardian_request');--> statement-breakpoint
CREATE TABLE "slot_times" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"slot" smallint NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	CONSTRAINT "slot_times_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "slot_times_slot_check" CHECK ("slot_times"."slot" between 1 and 12),
	CONSTRAINT "slot_times_order_check" CHECK ("slot_times"."ends_at" > "slot_times"."starts_at"),
	CONSTRAINT "slot_times_dates_check" CHECK ("slot_times"."valid_to" is null or "slot_times"."valid_to" >= "slot_times"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "attendance_events" ADD COLUMN "clock_time" time;--> statement-breakpoint
ALTER TABLE "attendance_events" ADD COLUMN "authorisation" "attendance_authorisation";--> statement-breakpoint
ALTER TABLE "attendance_events" ADD COLUMN "authorised_by" text;--> statement-breakpoint
ALTER TABLE "slot_times" ADD CONSTRAINT "slot_times_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_authorised_by_users_id_fk" FOREIGN KEY ("authorised_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_clock_check" CHECK ("attendance_events"."kind" in ('late_entry', 'early_exit') or ("attendance_events"."clock_time" is null and "attendance_events"."authorisation" is null));--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_authorisation_check" CHECK (("attendance_events"."authorisation" is null) = ("attendance_events"."authorised_by" is null));