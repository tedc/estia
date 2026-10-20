-- The unique key comes first: the timetable references a teaching post together with its class.
ALTER TABLE "teachings" ADD CONSTRAINT "teachings_school_id_id_class_unique" UNIQUE("school_id","id","class_group_id");--> statement-breakpoint
CREATE TABLE "timetable_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"teaching_id" text NOT NULL,
	"weekday" smallint NOT NULL,
	"slot" smallint NOT NULL,
	"duration_minutes" smallint DEFAULT 60 NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	CONSTRAINT "timetable_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "timetable_entries_weekday_check" CHECK ("timetable_entries"."weekday" between 1 and 7),
	CONSTRAINT "timetable_entries_slot_check" CHECK ("timetable_entries"."slot" between 1 and 12),
	CONSTRAINT "timetable_entries_duration_check" CHECK ("timetable_entries"."duration_minutes" between 1 and 240),
	CONSTRAINT "timetable_entries_dates_check" CHECK ("timetable_entries"."valid_to" is null or "timetable_entries"."valid_to" >= "timetable_entries"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_teaching_fk" FOREIGN KEY ("school_id","teaching_id","class_group_id") REFERENCES "public"."teachings"("school_id","id","class_group_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "timetable_entries_class_idx" ON "timetable_entries" USING btree ("class_group_id");--> statement-breakpoint
CREATE INDEX "timetable_entries_teaching_idx" ON "timetable_entries" USING btree ("teaching_id");