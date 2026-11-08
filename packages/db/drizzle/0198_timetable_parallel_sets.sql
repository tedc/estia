CREATE TABLE "timetable_parallel_sets" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"name" text NOT NULL,
	"teaching_ids" text[] NOT NULL,
	"archived_at" timestamp with time zone,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timetable_parallel_sets_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "timetable_parallel_sets_name_check" CHECK (length("timetable_parallel_sets"."name") between 1 and 120 and cardinality("timetable_parallel_sets"."teaching_ids") between 2 and 60)
);
--> statement-breakpoint
ALTER TABLE "timetable_parallel_sets" ADD CONSTRAINT "timetable_parallel_sets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_parallel_sets" ADD CONSTRAINT "timetable_parallel_sets_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_parallel_sets" ADD CONSTRAINT "timetable_parallel_sets_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "timetable_parallel_sets_year_idx" ON "timetable_parallel_sets" USING btree ("school_year_id");