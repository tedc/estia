CREATE TABLE "trip_companion_hours" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"companion_id" text NOT NULL,
	"date" date NOT NULL,
	"minutes" smallint NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_companion_hours_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "trip_companion_hours_minutes_check" CHECK ("trip_companion_hours"."minutes" > 0 and "trip_companion_hours"."minutes" <= 1440),
	CONSTRAINT "trip_companion_hours_note_check" CHECK ("trip_companion_hours"."note" is null or btrim("trip_companion_hours"."note") <> '')
);
--> statement-breakpoint
ALTER TABLE "trip_companion_hours" ADD CONSTRAINT "trip_companion_hours_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_hours" ADD CONSTRAINT "trip_companion_hours_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_hours" ADD CONSTRAINT "trip_companion_hours_companion_fk" FOREIGN KEY ("school_id","companion_id") REFERENCES "public"."trip_companions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trip_companion_hours_companion_idx" ON "trip_companion_hours" USING btree ("companion_id");