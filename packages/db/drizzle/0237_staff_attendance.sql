CREATE TABLE "staff_attendance_closings" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"month" text NOT NULL,
	"expected_minutes" integer NOT NULL,
	"worked_minutes" integer NOT NULL,
	"late_minutes" integer NOT NULL,
	"owed_minutes" integer NOT NULL,
	"overtime_minutes" integer NOT NULL,
	"owed_entry_id" text,
	"overtime_entry_id" text,
	"closed_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_attendance_closings_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_attendance_closings_month_check" CHECK ("staff_attendance_closings"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "staff_attendance_closings_minutes_check" CHECK ("staff_attendance_closings"."expected_minutes" >= 0 and "staff_attendance_closings"."worked_minutes" >= 0 and "staff_attendance_closings"."late_minutes" >= 0 and "staff_attendance_closings"."owed_minutes" >= 0 and "staff_attendance_closings"."overtime_minutes" >= 0),
	CONSTRAINT "staff_attendance_closings_entries_check" CHECK (("staff_attendance_closings"."owed_minutes" > 0) = ("staff_attendance_closings"."owed_entry_id" is not null) and ("staff_attendance_closings"."overtime_minutes" > 0) = ("staff_attendance_closings"."overtime_entry_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "staff_badges" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"code" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_badges_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_badges_code_check" CHECK ("staff_badges"."code" ~ '^[0-9A-Za-z-]{1,32}$')
);
--> statement-breakpoint
CREATE TABLE "staff_clock_ins" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"time" time NOT NULL,
	"direction" text NOT NULL,
	"source" text NOT NULL,
	"reason" text,
	"note" text,
	"batch_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_clock_ins_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_clock_ins_direction_check" CHECK ("staff_clock_ins"."direction" in ('in', 'out')),
	CONSTRAINT "staff_clock_ins_source_check" CHECK ("staff_clock_ins"."source" in ('sheet', 'device', 'api', 'manual')),
	CONSTRAINT "staff_clock_ins_reason_check" CHECK (("staff_clock_ins"."source" = 'manual') = ("staff_clock_ins"."reason" is not null and length(btrim("staff_clock_ins"."reason")) >= 3))
);
--> statement-breakpoint
CREATE TABLE "staff_rest_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applicant_id" text NOT NULL,
	"date" date NOT NULL,
	"minutes" smallint NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"hour_bank_entry_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_rest_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_rest_requests_minutes_check" CHECK ("staff_rest_requests"."minutes" between 1 and 1440),
	CONSTRAINT "staff_rest_requests_status_check" CHECK ("staff_rest_requests"."status" in ('pending', 'approved', 'rejected')),
	CONSTRAINT "staff_rest_requests_decision_check" CHECK (("staff_rest_requests"."status" = 'pending' and "staff_rest_requests"."decided_by" is null and "staff_rest_requests"."decided_at" is null)
        or ("staff_rest_requests"."status" <> 'pending' and "staff_rest_requests"."decided_by" is not null and "staff_rest_requests"."decided_at" is not null)),
	CONSTRAINT "staff_rest_requests_rejection_check" CHECK ("staff_rest_requests"."status" <> 'rejected' or ("staff_rest_requests"."decision_reason" is not null and btrim("staff_rest_requests"."decision_reason") <> '')),
	CONSTRAINT "staff_rest_requests_hour_bank_check" CHECK (("staff_rest_requests"."status" = 'approved') = ("staff_rest_requests"."hour_bank_entry_id" is not null)),
	CONSTRAINT "staff_rest_requests_withdrawal_check" CHECK ("staff_rest_requests"."cancelled_at" is null or "staff_rest_requests"."status" = 'pending')
);
--> statement-breakpoint
CREATE TABLE "staff_schedules" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"weekday" smallint NOT NULL,
	"kind" text NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_schedules_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_schedules_weekday_check" CHECK ("staff_schedules"."weekday" between 1 and 7),
	CONSTRAINT "staff_schedules_kind_check" CHECK ("staff_schedules"."kind" in ('shift', 'return')),
	CONSTRAINT "staff_schedules_times_check" CHECK ("staff_schedules"."ends_at" > "staff_schedules"."starts_at"),
	CONSTRAINT "staff_schedules_dates_check" CHECK ("staff_schedules"."valid_to" is null or "staff_schedules"."valid_to" >= "staff_schedules"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_clock_recording" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_tolerance_minutes" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_overtime_minimum_minutes" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_overtime_block_minutes" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_off_closure_kinds" text[] DEFAULT '{local_holiday}' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_attendance_closings" ADD CONSTRAINT "staff_attendance_closings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance_closings" ADD CONSTRAINT "staff_attendance_closings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance_closings" ADD CONSTRAINT "staff_attendance_closings_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance_closings" ADD CONSTRAINT "staff_attendance_closings_owed_fk" FOREIGN KEY ("school_id","owed_entry_id") REFERENCES "public"."hour_bank_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_attendance_closings" ADD CONSTRAINT "staff_attendance_closings_overtime_fk" FOREIGN KEY ("school_id","overtime_entry_id") REFERENCES "public"."hour_bank_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_badges" ADD CONSTRAINT "staff_badges_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_badges" ADD CONSTRAINT "staff_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_badges" ADD CONSTRAINT "staff_badges_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_clock_ins" ADD CONSTRAINT "staff_clock_ins_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_clock_ins" ADD CONSTRAINT "staff_clock_ins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_clock_ins" ADD CONSTRAINT "staff_clock_ins_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_rest_requests" ADD CONSTRAINT "staff_rest_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_rest_requests" ADD CONSTRAINT "staff_rest_requests_applicant_id_users_id_fk" FOREIGN KEY ("applicant_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_rest_requests" ADD CONSTRAINT "staff_rest_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_rest_requests" ADD CONSTRAINT "staff_rest_requests_hour_bank_fk" FOREIGN KEY ("school_id","hour_bank_entry_id") REFERENCES "public"."hour_bank_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_schedules" ADD CONSTRAINT "staff_schedules_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_schedules" ADD CONSTRAINT "staff_schedules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_schedules" ADD CONSTRAINT "staff_schedules_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_attendance_closings_once_idx" ON "staff_attendance_closings" USING btree ("school_id","user_id","month") WHERE "staff_attendance_closings"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_badges_code_idx" ON "staff_badges" USING btree ("school_id","code") WHERE "staff_badges"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "staff_clock_ins_user_idx" ON "staff_clock_ins" USING btree ("user_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_clock_ins_once_idx" ON "staff_clock_ins" USING btree ("school_id","user_id","date","time","direction") WHERE "staff_clock_ins"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "staff_rest_requests_applicant_idx" ON "staff_rest_requests" USING btree ("applicant_id");--> statement-breakpoint
CREATE INDEX "staff_schedules_user_idx" ON "staff_schedules" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_attendance_check" CHECK ("schools"."staff_clock_recording" in ('paper', 'digital', 'both') and "schools"."staff_tolerance_minutes" between 0 and 120 and "schools"."staff_overtime_minimum_minutes" between 0 and 240 and "schools"."staff_overtime_block_minutes" between 1 and 60);