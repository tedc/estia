CREATE TYPE "public"."resource_booking_status" AS ENUM('pending', 'approved');--> statement-breakpoint
ALTER TABLE "resource_bookings" ADD COLUMN "series_id" text;--> statement-breakpoint
ALTER TABLE "resource_bookings" ADD COLUMN "status" "resource_booking_status" DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "resource_bookings" ADD COLUMN "approved_by" text;--> statement-breakpoint
ALTER TABLE "resource_bookings" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "resources" ADD COLUMN "needs_approval" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "booking_max_minutes" smallint DEFAULT 480 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "booking_max_repeat_weeks" smallint DEFAULT 40 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "booking_timetable_blocks" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "booking_unknown_bell_blocks_day" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "booking_approvers" text DEFAULT 'office' NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD COLUMN "resource_id" text;--> statement-breakpoint
ALTER TABLE "resource_bookings" ADD CONSTRAINT "resource_bookings_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_resource_fk" FOREIGN KEY ("school_id","resource_id") REFERENCES "public"."resources"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "resource_bookings_series_idx" ON "resource_bookings" USING btree ("series_id");--> statement-breakpoint
CREATE INDEX "timetable_entries_resource_idx" ON "timetable_entries" USING btree ("resource_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_booking_max_minutes_check" CHECK ("schools"."booking_max_minutes" between 15 and 1440);--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_booking_max_repeat_weeks_check" CHECK ("schools"."booking_max_repeat_weeks" between 1 and 60);