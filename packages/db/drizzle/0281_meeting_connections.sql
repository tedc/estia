CREATE TABLE "meeting_connection_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"report_id" text NOT NULL,
	"meeting_id" text NOT NULL,
	"attendance_id" text,
	"row_number" integer NOT NULL,
	"email" text,
	"display_name" text,
	"first_joined_at" timestamp with time zone,
	"last_left_at" timestamp with time zone,
	"duration_seconds" bigint,
	"match" text NOT NULL,
	"duplicate" boolean NOT NULL,
	CONSTRAINT "meeting_connection_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_connection_entries_report_row_unique" UNIQUE("report_id","row_number"),
	CONSTRAINT "meeting_connection_entries_row_check" CHECK ("meeting_connection_entries"."row_number" > 0),
	CONSTRAINT "meeting_connection_entries_duration_check" CHECK ("meeting_connection_entries"."duration_seconds" is null or "meeting_connection_entries"."duration_seconds" >= 0),
	CONSTRAINT "meeting_connection_entries_times_check" CHECK ("meeting_connection_entries"."first_joined_at" is null or "meeting_connection_entries"."last_left_at" is null or "meeting_connection_entries"."last_left_at" >= "meeting_connection_entries"."first_joined_at"),
	CONSTRAINT "meeting_connection_entries_match_check" CHECK ("meeting_connection_entries"."match" in ('matched', 'unmatched', 'missing_email', 'ambiguous') and (("meeting_connection_entries"."match" = 'matched') = ("meeting_connection_entries"."attendance_id" is not null)))
);
--> statement-breakpoint
CREATE TABLE "meeting_connection_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"meeting_id" text NOT NULL,
	"provider" text NOT NULL,
	"file_name" text NOT NULL,
	"sha256" text NOT NULL,
	"fingerprint" text NOT NULL,
	"mapping" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "meeting_connection_reports_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_connection_reports_school_meeting_id_unique" UNIQUE("school_id","meeting_id","id"),
	CONSTRAINT "meeting_connection_reports_provider_check" CHECK ("meeting_connection_reports"."provider" in ('google_meet', 'microsoft_teams', 'other')),
	CONSTRAINT "meeting_connection_reports_filename_check" CHECK (length(btrim("meeting_connection_reports"."file_name")) between 1 and 200),
	CONSTRAINT "meeting_connection_reports_hash_check" CHECK ("meeting_connection_reports"."sha256" ~ '^[0-9a-f]{64}$' and "meeting_connection_reports"."fingerprint" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "body_meetings" ADD COLUMN "online_url" text;--> statement-breakpoint
-- The referenced key must exist before adding the entries' same-meeting foreign key.
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_school_meeting_id_unique" UNIQUE("school_id","meeting_id","id");--> statement-breakpoint
ALTER TABLE "meeting_connection_entries" ADD CONSTRAINT "meeting_connection_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_connection_entries" ADD CONSTRAINT "meeting_connection_entries_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_connection_entries" ADD CONSTRAINT "meeting_connection_entries_report_fk" FOREIGN KEY ("school_id","meeting_id","report_id") REFERENCES "public"."meeting_connection_reports"("school_id","meeting_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_connection_entries" ADD CONSTRAINT "meeting_connection_entries_attendance_fk" FOREIGN KEY ("school_id","meeting_id","attendance_id") REFERENCES "public"."meeting_attendance"("school_id","meeting_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_connection_reports" ADD CONSTRAINT "meeting_connection_reports_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_connection_reports" ADD CONSTRAINT "meeting_connection_reports_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_connection_reports" ADD CONSTRAINT "meeting_connection_reports_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_connection_reports_active_unique" ON "meeting_connection_reports" USING btree ("school_id","meeting_id","fingerprint") WHERE "meeting_connection_reports"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "meeting_connection_reports_meeting_idx" ON "meeting_connection_reports" USING btree ("meeting_id","created_at","id");
