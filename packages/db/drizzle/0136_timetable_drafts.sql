CREATE TYPE "public"."timetable_draft_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "timetable_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"status" timetable_draft_status DEFAULT 'queued' NOT NULL,
	"seed" integer NOT NULL,
	"iterations" integer NOT NULL,
	"input" jsonb NOT NULL,
	"lesson_posts" jsonb NOT NULL,
	"result" jsonb,
	"error" text,
	"requested_by" text NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "timetable_drafts_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "timetable_drafts_iterations_check" CHECK ("timetable_drafts"."iterations" between 1000 and 5000000)
);
--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "timetable_drafts_year_idx" ON "timetable_drafts" USING btree ("school_year_id");--> statement-breakpoint
CREATE INDEX "timetable_drafts_queued_idx" ON "timetable_drafts" USING btree ("status") WHERE "timetable_drafts"."status" = 'queued';