ALTER TABLE "timetable_drafts" ADD COLUMN "locked" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "based_on" text;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD COLUMN "edited_by" text;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_edited_by_users_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_drafts" ADD CONSTRAINT "timetable_drafts_based_on_fk" FOREIGN KEY ("school_id","based_on") REFERENCES "public"."timetable_drafts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "timetable_drafts_running_idx" ON "timetable_drafts" USING btree ("started_at") WHERE "timetable_drafts"."status" = 'running';