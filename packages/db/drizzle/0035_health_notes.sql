CREATE TYPE "public"."health_note_kind" AS ENUM('life_saving_medication', 'severe_allergy', 'other');--> statement-breakpoint
CREATE TABLE "student_health_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"kind" "health_note_kind" NOT NULL,
	"text" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_health_notes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_health_notes_text_check" CHECK (btrim("student_health_notes"."text") <> '')
);
--> statement-breakpoint
ALTER TABLE "student_health_notes" ADD CONSTRAINT "student_health_notes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_health_notes" ADD CONSTRAINT "student_health_notes_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_health_notes" ADD CONSTRAINT "student_health_notes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_health_notes_student_idx" ON "student_health_notes" USING btree ("student_id");