ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'class_day_sheet';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'evacuation_roll_call';--> statement-breakpoint
CREATE TABLE "class_day_sheets" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "class_day_sheets_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "evacuation_roll_calls" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"list_time" text,
	"called_at" text NOT NULL,
	"source" text NOT NULL,
	"class_event_id" text,
	"expected_count" smallint NOT NULL,
	"present_student_ids" text[] NOT NULL,
	"missing_student_ids" text[] NOT NULL,
	"extra_student_ids" text[] NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "evacuation_roll_calls_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "evacuation_roll_calls_slot_check" CHECK ("evacuation_roll_calls"."slot" between 1 and 12),
	CONSTRAINT "evacuation_roll_calls_source_check" CHECK ("evacuation_roll_calls"."source" in ('register', 'paper'))
);
--> statement-breakpoint
CREATE TABLE "lesson_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"teacher_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "lesson_paper_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "lesson_paper_signatures_slot_check" CHECK ("lesson_paper_signatures"."slot" between 1 and 12)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "lesson_signature_channel" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "evacuation_roll_call_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_day_sheets" ADD CONSTRAINT "class_day_sheets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_day_sheets" ADD CONSTRAINT "class_day_sheets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_day_sheets" ADD CONSTRAINT "class_day_sheets_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_class_event_fk" FOREIGN KEY ("school_id","class_event_id") REFERENCES "public"."class_events"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "class_day_sheets_day_unique" ON "class_day_sheets" USING btree ("school_id","class_group_id","date");--> statement-breakpoint
CREATE INDEX "evacuation_roll_calls_class_date_idx" ON "evacuation_roll_calls" USING btree ("class_group_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "evacuation_roll_calls_standing_unique" ON "evacuation_roll_calls" USING btree ("school_id","class_group_id","date","slot") WHERE "evacuation_roll_calls"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "lesson_paper_signatures_class_date_idx" ON "lesson_paper_signatures" USING btree ("class_group_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_paper_signatures_standing_unique" ON "lesson_paper_signatures" USING btree ("school_id","class_group_id","date","slot","teacher_id") WHERE "lesson_paper_signatures"."cancelled_at" is null;