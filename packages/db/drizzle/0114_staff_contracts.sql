CREATE TABLE "staff_contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"valid_from" date NOT NULL,
	"service_start_on" date,
	"weekly_minutes" smallint,
	"part_time_percent" smallint DEFAULT 100 NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_contracts_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_contracts_weekly_minutes_check" CHECK ("staff_contracts"."weekly_minutes" is null or "staff_contracts"."weekly_minutes" between 60 and 3000),
	CONSTRAINT "staff_contracts_part_time_check" CHECK ("staff_contracts"."part_time_percent" between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD CONSTRAINT "staff_contracts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD CONSTRAINT "staff_contracts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD CONSTRAINT "staff_contracts_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_contracts_user_idx" ON "staff_contracts" USING btree ("user_id","valid_from");