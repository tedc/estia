CREATE TYPE "public"."school_profile" AS ENUM('liceo', 'tecnico', 'professionale', 'artistico');--> statement-breakpoint
CREATE TABLE "teacher_timetable_terms" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"unavailable" jsonb DEFAULT '[]' NOT NULL,
	"max_per_day" smallint,
	"free_day_among" smallint[] DEFAULT '{}' NOT NULL,
	"start_from" smallint,
	"end_by" smallint,
	"wishes_sent_at" timestamp with time zone,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teacher_timetable_terms_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "teacher_timetable_terms_max_check" CHECK ("teacher_timetable_terms"."max_per_day" is null or "teacher_timetable_terms"."max_per_day" between 1 and 8),
	CONSTRAINT "teacher_timetable_terms_wish_check" CHECK (("teacher_timetable_terms"."start_from" is null or "teacher_timetable_terms"."start_from" between 1 and 12)
        and ("teacher_timetable_terms"."end_by" is null or "teacher_timetable_terms"."end_by" between 1 and 12)
        and ("teacher_timetable_terms"."start_from" is null or "teacher_timetable_terms"."end_by" is null or "teacher_timetable_terms"."start_from" <= "teacher_timetable_terms"."end_by")
        and "teacher_timetable_terms"."free_day_among" <@ '{1,2,3,4,5,6}'::smallint[])
);
--> statement-breakpoint
CREATE TABLE "teaching_loads" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"teaching_id" text NOT NULL,
	"weekly_hours" smallint NOT NULL,
	"block_size" smallint,
	"max_per_day" smallint,
	"room_ids" text[] DEFAULT '{}' NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teaching_loads_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "teaching_loads_hours_check" CHECK ("teaching_loads"."weekly_hours" between 1 and 40),
	CONSTRAINT "teaching_loads_block_check" CHECK ("teaching_loads"."block_size" is null or "teaching_loads"."block_size" between 1 and 3),
	CONSTRAINT "teaching_loads_max_check" CHECK ("teaching_loads"."max_per_day" is null or ("teaching_loads"."max_per_day" between 1 and 8
        and ("teaching_loads"."block_size" is null or "teaching_loads"."block_size" <= "teaching_loads"."max_per_day")))
);
--> statement-breakpoint
CREATE TABLE "timetable_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"days" smallint[] NOT NULL,
	"morning_slots" smallint NOT NULL,
	"afternoon_days" smallint[] DEFAULT '{}' NOT NULL,
	"afternoon_slots" smallint DEFAULT 0 NOT NULL,
	"profile" "school_profile" NOT NULL,
	"accepts_wishes" boolean DEFAULT false NOT NULL,
	"weights" jsonb,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timetable_settings_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "timetable_settings_slots_check" CHECK ("timetable_settings"."morning_slots" between 1 and 8 and "timetable_settings"."afternoon_slots" between 0 and 6
        and "timetable_settings"."morning_slots" + "timetable_settings"."afternoon_slots" <= 12),
	CONSTRAINT "timetable_settings_days_check" CHECK (cardinality("timetable_settings"."days") between 1 and 6 and "timetable_settings"."days" <@ '{1,2,3,4,5,6}'::smallint[]
        and "timetable_settings"."afternoon_days" <@ "timetable_settings"."days")
);
--> statement-breakpoint
ALTER TABLE "teacher_timetable_terms" ADD CONSTRAINT "teacher_timetable_terms_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_timetable_terms" ADD CONSTRAINT "teacher_timetable_terms_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_timetable_terms" ADD CONSTRAINT "teacher_timetable_terms_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_timetable_terms" ADD CONSTRAINT "teacher_timetable_terms_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_loads" ADD CONSTRAINT "teaching_loads_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_loads" ADD CONSTRAINT "teaching_loads_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_loads" ADD CONSTRAINT "teaching_loads_teaching_fk" FOREIGN KEY ("school_id","teaching_id") REFERENCES "public"."teachings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD CONSTRAINT "timetable_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD CONSTRAINT "timetable_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD CONSTRAINT "timetable_settings_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "teacher_timetable_terms_unique" ON "teacher_timetable_terms" USING btree ("school_id","school_year_id","teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teaching_loads_teaching_unique" ON "teaching_loads" USING btree ("school_id","teaching_id");--> statement-breakpoint
CREATE UNIQUE INDEX "timetable_settings_year_unique" ON "timetable_settings" USING btree ("school_id","school_year_id");