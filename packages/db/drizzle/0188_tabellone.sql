ALTER TABLE "schools" ADD COLUMN "tabellone_suspension" text DEFAULT 'shown' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "tabellone_visible_days" smallint;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD COLUMN "published_by" text;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_tabellone_check" CHECK ("schools"."tabellone_suspension" in ('shown', 'pending') and ("schools"."tabellone_visible_days" is null or "schools"."tabellone_visible_days" between 1 and 366));--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_published_check" CHECK ("scrutinies"."published_at" is null or ("scrutinies"."closed_at" is not null and "scrutinies"."published_by" is not null and "scrutinies"."published_at" >= "scrutinies"."closed_at"));