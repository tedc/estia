ALTER TABLE "schools" ADD COLUMN "trip_class_away_percent" smallint DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_trip_class_away_check" CHECK ("schools"."trip_class_away_percent" between 1 and 100);--> statement-breakpoint
-- The presidenza sets it (POST /school/trip-settings).
GRANT UPDATE (trip_class_away_percent) ON schools TO registro_app;
