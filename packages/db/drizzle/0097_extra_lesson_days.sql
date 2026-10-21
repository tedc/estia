CREATE TABLE "calendar_extra_days" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"date" date NOT NULL,
	"campus_id" text,
	"class_group_id" text,
	"description" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "calendar_extra_days_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "calendar_extra_days_scope_check" CHECK ("calendar_extra_days"."campus_id" is null or "calendar_extra_days"."class_group_id" is null),
	CONSTRAINT "calendar_extra_days_description_check" CHECK (btrim("calendar_extra_days"."description") <> '')
);
--> statement-breakpoint
ALTER TABLE "calendar_extra_days" ADD CONSTRAINT "calendar_extra_days_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_extra_days" ADD CONSTRAINT "calendar_extra_days_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_extra_days" ADD CONSTRAINT "calendar_extra_days_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_extra_days" ADD CONSTRAINT "calendar_extra_days_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_extra_days" ADD CONSTRAINT "calendar_extra_days_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_extra_days_year_idx" ON "calendar_extra_days" USING btree ("school_year_id");