CREATE TYPE "public"."hour_bank_kind" AS ENUM('owed', 'recovered', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."staff_absence_kind" AS ENUM('illness', 'leave', 'short_permit', 'training', 'strike', 'union', 'other');--> statement-breakpoint
CREATE TABLE "hour_bank_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"teacher_id" text NOT NULL,
	"date" date NOT NULL,
	"kind" "hour_bank_kind" NOT NULL,
	"minutes" smallint NOT NULL,
	"substitution_id" text,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hour_bank_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hour_bank_entries_minutes_check" CHECK (("hour_bank_entries"."kind" = 'adjustment' and "hour_bank_entries"."minutes" <> 0) or ("hour_bank_entries"."kind" <> 'adjustment' and "hour_bank_entries"."minutes" > 0))
);
--> statement-breakpoint
CREATE TABLE "staff_absences" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"kind" "staff_absence_kind" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"from_slot" smallint,
	"to_slot" smallint,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_absences_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_absences_dates_check" CHECK ("staff_absences"."ends_on" >= "staff_absences"."starts_on"),
	CONSTRAINT "staff_absences_slots_check" CHECK (("staff_absences"."from_slot" is null and "staff_absences"."to_slot" is null) or ("staff_absences"."from_slot" is not null and "staff_absences"."to_slot" is not null and "staff_absences"."from_slot" <= "staff_absences"."to_slot" and "staff_absences"."starts_on" = "staff_absences"."ends_on"))
);
--> statement-breakpoint
CREATE TABLE "staff_availability" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"teacher_id" text NOT NULL,
	"weekday" smallint NOT NULL,
	"slot" smallint NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_availability_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_availability_weekday_check" CHECK ("staff_availability"."weekday" between 1 and 7),
	CONSTRAINT "staff_availability_slot_check" CHECK ("staff_availability"."slot" between 1 and 12),
	CONSTRAINT "staff_availability_dates_check" CHECK ("staff_availability"."valid_to" is null or "staff_availability"."valid_to" >= "staff_availability"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "hour_bank_entries" ADD CONSTRAINT "hour_bank_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hour_bank_entries" ADD CONSTRAINT "hour_bank_entries_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hour_bank_entries" ADD CONSTRAINT "hour_bank_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hour_bank_entries" ADD CONSTRAINT "hour_bank_entries_substitution_fk" FOREIGN KEY ("school_id","substitution_id") REFERENCES "public"."substitutions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_absences" ADD CONSTRAINT "staff_absences_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_absences" ADD CONSTRAINT "staff_absences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_absences" ADD CONSTRAINT "staff_absences_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD CONSTRAINT "staff_availability_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD CONSTRAINT "staff_availability_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD CONSTRAINT "staff_availability_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hour_bank_entries_teacher_idx" ON "hour_bank_entries" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "staff_absences_user_idx" ON "staff_absences" USING btree ("user_id");