CREATE TYPE "public"."lesson_tag" AS ENUM('civic_education', 'orientation');--> statement-breakpoint
CREATE TABLE "pcto_activities" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"activity" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"minutes" integer NOT NULL,
	"tutor_name" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "pcto_activities_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "pcto_activities_dates_check" CHECK ("pcto_activities"."starts_on" <= "pcto_activities"."ends_on"),
	CONSTRAINT "pcto_activities_minutes_check" CHECK ("pcto_activities"."minutes" > 0),
	CONSTRAINT "pcto_activities_text_check" CHECK (btrim("pcto_activities"."activity") <> '' and btrim("pcto_activities"."tutor_name") <> '')
);
--> statement-breakpoint
CREATE TABLE "lesson_tags" (
	"school_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"tag" "lesson_tag" NOT NULL,
	CONSTRAINT "lesson_tags_lesson_id_tag_pk" PRIMARY KEY("lesson_id","tag")
);
--> statement-breakpoint
ALTER TABLE "pcto_activities" ADD CONSTRAINT "pcto_activities_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pcto_activities" ADD CONSTRAINT "pcto_activities_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pcto_activities" ADD CONSTRAINT "pcto_activities_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pcto_activities" ADD CONSTRAINT "pcto_activities_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_tags" ADD CONSTRAINT "lesson_tags_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_tags" ADD CONSTRAINT "lesson_tags_lesson_fk" FOREIGN KEY ("school_id","lesson_id") REFERENCES "public"."lessons"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pcto_activities_student_idx" ON "pcto_activities" USING btree ("student_id");