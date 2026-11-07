ALTER TABLE "timetable_drafts" ADD COLUMN "published_from" date;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "published_by" text;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
GRANT UPDATE (published_from, published_by) ON timetable_drafts TO registro_app;
