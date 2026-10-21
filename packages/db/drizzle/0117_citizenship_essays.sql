CREATE TABLE "citizenship_essays" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"topic" text NOT NULL,
	"held_on" date NOT NULL,
	"grade" smallint NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "citizenship_essays_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "citizenship_essays_grade_check" CHECK ("citizenship_essays"."grade" between 1 and 10),
	CONSTRAINT "citizenship_essays_topic_check" CHECK (btrim("citizenship_essays"."topic") <> ''),
	CONSTRAINT "citizenship_essays_note_check" CHECK ("citizenship_essays"."note" is null or btrim("citizenship_essays"."note") <> '')
);
--> statement-breakpoint
ALTER TABLE "citizenship_essays" ADD CONSTRAINT "citizenship_essays_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citizenship_essays" ADD CONSTRAINT "citizenship_essays_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citizenship_essays" ADD CONSTRAINT "citizenship_essays_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citizenship_essays" ADD CONSTRAINT "citizenship_essays_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "citizenship_essays_unique" ON "citizenship_essays" USING btree ("scrutiny_id","student_id") WHERE "citizenship_essays"."cancelled_at" is null;