CREATE TYPE "public"."out_of_class_kind" AS ENUM('pcto', 'orientation', 'help_desk', 'competition', 'assembly', 'other');--> statement-breakpoint
CREATE TABLE "out_of_class_activities" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"date" date NOT NULL,
	"from_slot" smallint NOT NULL,
	"to_slot" smallint NOT NULL,
	"kind" "out_of_class_kind" NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "out_of_class_activities_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "out_of_class_activities_slots_check" CHECK ("out_of_class_activities"."from_slot" between 1 and 12 and "out_of_class_activities"."to_slot" between "out_of_class_activities"."from_slot" and 12),
	CONSTRAINT "out_of_class_activities_note_check" CHECK ("out_of_class_activities"."kind" <> 'other' or ("out_of_class_activities"."note" is not null and btrim("out_of_class_activities"."note") <> ''))
);
--> statement-breakpoint
ALTER TABLE "out_of_class_activities" ADD CONSTRAINT "out_of_class_activities_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "out_of_class_activities" ADD CONSTRAINT "out_of_class_activities_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "out_of_class_activities" ADD CONSTRAINT "out_of_class_activities_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "out_of_class_activities_student_date_idx" ON "out_of_class_activities" USING btree ("student_id","date");