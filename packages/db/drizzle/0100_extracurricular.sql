CREATE TABLE "extracurricular_activities" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"tag" "lesson_tag" NOT NULL,
	"date" date NOT NULL,
	"minutes" smallint NOT NULL,
	"description" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "extracurricular_activities_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "extracurricular_activities_minutes_check" CHECK ("extracurricular_activities"."minutes" > 0 and "extracurricular_activities"."minutes" <= 600),
	CONSTRAINT "extracurricular_activities_description_check" CHECK (btrim("extracurricular_activities"."description") <> '')
);
--> statement-breakpoint
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracurricular_activities" ADD CONSTRAINT "extracurricular_activities_class_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "extracurricular_activities_class_idx" ON "extracurricular_activities" USING btree ("class_group_id");