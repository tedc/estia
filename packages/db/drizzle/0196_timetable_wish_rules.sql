ALTER TABLE "timetable_settings" ADD COLUMN "wishes_deadline" date;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD COLUMN "wish_kinds" text[] DEFAULT '{free_day,start_from,end_by}' NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD COLUMN "wishes_min_free_days" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_settings" ADD CONSTRAINT "timetable_settings_wishes_check" CHECK ("timetable_settings"."wishes_min_free_days" between 1 and 6
        and "timetable_settings"."wish_kinds" <@ '{free_day,start_from,end_by}'::text[]);