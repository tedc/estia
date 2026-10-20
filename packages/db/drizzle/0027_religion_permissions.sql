CREATE TYPE "public"."exemption_kind" AS ENUM('physical_education_practice', 'other');--> statement-breakpoint
CREATE TYPE "public"."religion_choice" AS ENUM('catholic_religion', 'alternative_activity', 'assisted_study', 'unassisted_study', 'leave_school');--> statement-breakpoint
CREATE TYPE "public"."standing_permission_kind" AS ENUM('early_exit', 'late_entry');--> statement-breakpoint
ALTER TYPE "public"."attendance_authorisation" ADD VALUE 'standing_permission';--> statement-breakpoint
CREATE TABLE "exemptions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"kind" "exemption_kind" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "exemptions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "exemptions_dates_check" CHECK ("exemptions"."starts_on" <= "exemptions"."ends_on"),
	CONSTRAINT "exemptions_note_check" CHECK ("exemptions"."kind" <> 'other' or ("exemptions"."note" is not null and btrim("exemptions"."note") <> ''))
);
--> statement-breakpoint
CREATE TABLE "religion_choices" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"choice" "religion_choice" NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "religion_choices_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "standing_permissions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"kind" "standing_permission_kind" NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"clock_time" time NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text NOT NULL,
	"counts_as_derogation" boolean DEFAULT false NOT NULL,
	"granted_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "standing_permissions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "standing_permissions_dates_check" CHECK ("standing_permissions"."starts_on" <= "standing_permissions"."ends_on"),
	CONSTRAINT "standing_permissions_weekdays_check" CHECK (cardinality("standing_permissions"."weekdays") > 0 and "standing_permissions"."weekdays" <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
	CONSTRAINT "standing_permissions_reason_check" CHECK (btrim("standing_permissions"."reason") <> '')
);
--> statement-breakpoint
ALTER TABLE "attendance_events" ADD COLUMN "standing_permission_id" text;--> statement-breakpoint
ALTER TABLE "exemptions" ADD CONSTRAINT "exemptions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exemptions" ADD CONSTRAINT "exemptions_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exemptions" ADD CONSTRAINT "exemptions_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "religion_choices" ADD CONSTRAINT "religion_choices_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "religion_choices" ADD CONSTRAINT "religion_choices_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "religion_choices" ADD CONSTRAINT "religion_choices_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "religion_choices" ADD CONSTRAINT "religion_choices_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permissions" ADD CONSTRAINT "standing_permissions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permissions" ADD CONSTRAINT "standing_permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permissions" ADD CONSTRAINT "standing_permissions_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exemptions_student_idx" ON "exemptions" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "religion_choices_standing_unique" ON "religion_choices" USING btree ("school_id","student_id","school_year_id") WHERE "religion_choices"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "standing_permissions_student_idx" ON "standing_permissions" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_permission_fk" FOREIGN KEY ("school_id","standing_permission_id") REFERENCES "public"."standing_permissions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_permission_check" CHECK ((coalesce("attendance_events"."authorisation"::text, '') = 'standing_permission') = ("attendance_events"."standing_permission_id" is not null));