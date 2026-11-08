CREATE TYPE "public"."textbook_format" AS ENUM('print_with_digital', 'mixed', 'digital');--> statement-breakpoint
ALTER TYPE "public"."deliberation_link_kind" ADD VALUE 'textbook_cap_motivation';--> statement-breakpoint
CREATE TABLE "textbook_cap_motivations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"level" smallint NOT NULL,
	"course_id" text,
	"motivation" text NOT NULL,
	"reference" text NOT NULL,
	"deliberation_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_cap_motivations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_cap_motivations_level_check" CHECK ("textbook_cap_motivations"."level" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_mixed_reduction_percent" smallint DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_digital_reduction_percent" smallint DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD COLUMN "format" textbook_format DEFAULT 'print_with_digital' NOT NULL;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_course_fk" FOREIGN KEY ("school_id","course_id") REFERENCES "public"."courses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_deliberation_fk" FOREIGN KEY ("school_id","deliberation_id") REFERENCES "public"."deliberations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_cap_motivations_unique" ON "textbook_cap_motivations" USING btree ("school_id","school_year_id","level",coalesce("course_id", '')) WHERE "textbook_cap_motivations"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_reductions_check" CHECK ("schools"."textbook_mixed_reduction_percent" between 0 and 100 and "schools"."textbook_digital_reduction_percent" between 0 and 100);