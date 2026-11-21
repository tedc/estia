CREATE TABLE "accessibility_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"body" text NOT NULL,
	"contact_email" text,
	"page" text,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	CONSTRAINT "accessibility_reports_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "accessibility_reports_body_check" CHECK (length("accessibility_reports"."body") between 1 and 4000),
	CONSTRAINT "accessibility_reports_answer_check" CHECK (("accessibility_reports"."answer" is null and "accessibility_reports"."answered_at" is null and "accessibility_reports"."answered_by" is null) or ("accessibility_reports"."answer" is not null and length("accessibility_reports"."answer") between 1 and 4000 and "accessibility_reports"."answered_at" is not null and "accessibility_reports"."answered_by" is not null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "accessibility_statement_url" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "accessibility_contact_email" text;--> statement-breakpoint
ALTER TABLE "accessibility_reports" ADD CONSTRAINT "accessibility_reports_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accessibility_reports" ADD CONSTRAINT "accessibility_reports_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;