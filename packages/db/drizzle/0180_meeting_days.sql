CREATE TABLE "meeting_days" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"date" date NOT NULL,
	"from_time" text NOT NULL,
	"to_time" text NOT NULL,
	"block_minutes" smallint NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"class_group_ids" text[],
	"blocks_per_teacher" smallint DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "meeting_days_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_days_block_check" CHECK ("meeting_days"."block_minutes" between 5 and 60),
	CONSTRAINT "meeting_days_blocks_per_teacher_check" CHECK ("meeting_days"."blocks_per_teacher" between 1 and 10),
	CONSTRAINT "meeting_days_times_check" CHECK ("meeting_days"."from_time" < "meeting_days"."to_time")
);
--> statement-breakpoint
ALTER TABLE "meeting_slots" ADD COLUMN "meeting_day_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_day_blocks_per_teacher" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_days" ADD CONSTRAINT "meeting_days_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_days" ADD CONSTRAINT "meeting_days_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_days_date_idx" ON "meeting_days" USING btree ("school_id","date");--> statement-breakpoint
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_day_fk" FOREIGN KEY ("school_id","meeting_day_id") REFERENCES "public"."meeting_days"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_slots_day_idx" ON "meeting_slots" USING btree ("meeting_day_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_meeting_day_blocks_check" CHECK ("schools"."meeting_day_blocks_per_teacher" between 1 and 10);