ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'substitution_sheet';--> statement-breakpoint
CREATE TABLE "substitution_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"substitution_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "substitution_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "substitution_sheets" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"date" date NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "substitution_sheets_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "substitution_acknowledgement" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "substitution_lesson_signature" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "substitution_paper_signatures" ADD CONSTRAINT "substitution_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitution_paper_signatures" ADD CONSTRAINT "substitution_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitution_paper_signatures" ADD CONSTRAINT "substitution_paper_signatures_substitution_fk" FOREIGN KEY ("school_id","substitution_id") REFERENCES "public"."substitutions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitution_sheets" ADD CONSTRAINT "substitution_sheets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitution_sheets" ADD CONSTRAINT "substitution_sheets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "substitution_paper_signatures_standing_unique" ON "substitution_paper_signatures" USING btree ("school_id","substitution_id") WHERE "substitution_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "substitution_sheets_day_unique" ON "substitution_sheets" USING btree ("school_id","date");