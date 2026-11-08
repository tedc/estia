CREATE TABLE "lesson_topic_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lesson_id" text NOT NULL,
	"previous_topic" text NOT NULL,
	"revised_by" text NOT NULL,
	"revised_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_topic_revisions_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "topic_correction_days" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_topic_revisions" ADD CONSTRAINT "lesson_topic_revisions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_topic_revisions" ADD CONSTRAINT "lesson_topic_revisions_revised_by_users_id_fk" FOREIGN KEY ("revised_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_topic_revisions" ADD CONSTRAINT "lesson_topic_revisions_lesson_fk" FOREIGN KEY ("school_id","lesson_id") REFERENCES "public"."lessons"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_topic_revisions_lesson_idx" ON "lesson_topic_revisions" USING btree ("lesson_id","revised_at");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_topic_correction_days_check" CHECK ("schools"."topic_correction_days" between 0 and 30);