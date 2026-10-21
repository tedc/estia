CREATE TYPE "public"."annual_minutes_basis" AS ENUM('teaching_weeks', 'calendar');--> statement-breakpoint
CREATE TYPE "public"."calendar_closure_kind" AS ENUM('local_holiday', 'vacation', 'school_closure', 'suspension');--> statement-breakpoint
CREATE TABLE "calendar_closures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "calendar_closure_kind" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"campus_id" text,
	"class_group_id" text,
	"description" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "calendar_closures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "calendar_closures_dates_check" CHECK ("calendar_closures"."ends_on" >= "calendar_closures"."starts_on"),
	CONSTRAINT "calendar_closures_scope_check" CHECK ("calendar_closures"."campus_id" is null or "calendar_closures"."class_group_id" is null),
	CONSTRAINT "calendar_closures_description_check" CHECK (btrim("calendar_closures"."description") <> '')
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "lesson_weekdays" smallint[] DEFAULT '{1,2,3,4,5,6}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "annual_minutes_basis" "annual_minutes_basis" DEFAULT 'calendar' NOT NULL;--> statement-breakpoint
ALTER TABLE "school_years" ADD COLUMN "lessons_start_on" date;--> statement-breakpoint
ALTER TABLE "school_years" ADD COLUMN "lessons_end_on" date;--> statement-breakpoint
ALTER TABLE "calendar_closures" ADD CONSTRAINT "calendar_closures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_closures" ADD CONSTRAINT "calendar_closures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_closures" ADD CONSTRAINT "calendar_closures_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_closures" ADD CONSTRAINT "calendar_closures_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_closures" ADD CONSTRAINT "calendar_closures_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_closures_year_idx" ON "calendar_closures" USING btree ("school_year_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_lesson_weekdays_check" CHECK (cardinality("schools"."lesson_weekdays") > 0 and "schools"."lesson_weekdays" <@ '{1,2,3,4,5,6,7}'::smallint[]);--> statement-breakpoint
ALTER TABLE "school_years" ADD CONSTRAINT "school_years_lessons_check" CHECK (("school_years"."lessons_start_on" is null and "school_years"."lessons_end_on" is null) or ("school_years"."lessons_start_on" is not null and "school_years"."lessons_end_on" is not null and "school_years"."lessons_start_on" >= "school_years"."starts_on" and "school_years"."lessons_end_on" <= "school_years"."ends_on" and "school_years"."lessons_start_on" < "school_years"."lessons_end_on"));