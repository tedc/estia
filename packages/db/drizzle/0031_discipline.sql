CREATE TYPE "public"."disciplinary_body" AS ENUM('class_council', 'school_council');--> statement-breakpoint
CREATE TYPE "public"."disciplinary_measure_kind" AS ENUM('warning', 'suspension', 'suspension_with_attendance', 'community_service', 'other');--> statement-breakpoint
CREATE TABLE "disciplinary_measure_notes" (
	"school_id" text NOT NULL,
	"measure_id" text NOT NULL,
	"note_id" text NOT NULL,
	CONSTRAINT "disciplinary_measure_notes_measure_id_note_id_pk" PRIMARY KEY("measure_id","note_id")
);
--> statement-breakpoint
CREATE TABLE "disciplinary_measures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"body" "disciplinary_body" NOT NULL,
	"kind" "disciplinary_measure_kind" NOT NULL,
	"decided_on" date NOT NULL,
	"starts_on" date,
	"ends_on" date,
	"days" smallint,
	"description" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "disciplinary_measures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "disciplinary_measures_days_check" CHECK (("disciplinary_measures"."kind" in ('suspension', 'suspension_with_attendance') and "disciplinary_measures"."days" is not null and "disciplinary_measures"."days" > 0 and "disciplinary_measures"."starts_on" is not null) or ("disciplinary_measures"."kind" not in ('suspension', 'suspension_with_attendance') and "disciplinary_measures"."days" is null)),
	CONSTRAINT "disciplinary_measures_dates_check" CHECK (("disciplinary_measures"."starts_on" is null or "disciplinary_measures"."starts_on" >= "disciplinary_measures"."decided_on") and ("disciplinary_measures"."ends_on" is null or ("disciplinary_measures"."starts_on" is not null and "disciplinary_measures"."ends_on" >= "disciplinary_measures"."starts_on"))),
	CONSTRAINT "disciplinary_measures_description_check" CHECK (btrim("disciplinary_measures"."description") <> '')
);
--> statement-breakpoint
ALTER TABLE "disciplinary_measure_notes" ADD CONSTRAINT "disciplinary_measure_notes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_notes" ADD CONSTRAINT "disciplinary_measure_notes_measure_fk" FOREIGN KEY ("school_id","measure_id") REFERENCES "public"."disciplinary_measures"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_notes" ADD CONSTRAINT "disciplinary_measure_notes_note_fk" FOREIGN KEY ("school_id","note_id") REFERENCES "public"."notes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measures" ADD CONSTRAINT "disciplinary_measures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measures" ADD CONSTRAINT "disciplinary_measures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measures" ADD CONSTRAINT "disciplinary_measures_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "disciplinary_measures_student_idx" ON "disciplinary_measures" USING btree ("student_id");