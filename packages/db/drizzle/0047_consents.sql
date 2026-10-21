CREATE TYPE "public"."consent_answer" AS ENUM('accepted', 'refused');--> statement-breakpoint
CREATE TYPE "public"."consent_form_kind" AS ENUM('authorisation', 'photo_release', 'participation', 'other');--> statement-breakpoint
CREATE TABLE "consent_forms" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" "consent_form_kind" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"version" smallint DEFAULT 1 NOT NULL,
	"previous_form_id" text,
	"deadline" date,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "consent_forms_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "consent_forms_text_check" CHECK (btrim("consent_forms"."title") <> '' and btrim("consent_forms"."body") <> ''),
	CONSTRAINT "consent_forms_version_check" CHECK ("consent_forms"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "consent_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"form_id" text NOT NULL,
	"student_id" text NOT NULL,
	"class_group_id" text,
	CONSTRAINT "consent_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "consent_requests_unique" UNIQUE("form_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "consent_responses" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"request_id" text NOT NULL,
	"answer" "consent_answer" NOT NULL,
	"responded_by" text NOT NULL,
	"respondent_role" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "consent_responses_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "consent_responses_role_check" CHECK ("consent_responses"."respondent_role" in ('guardian', 'self'))
);
--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "consent_form_id" text;--> statement-breakpoint
ALTER TABLE "consent_forms" ADD CONSTRAINT "consent_forms_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_forms" ADD CONSTRAINT "consent_forms_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_forms" ADD CONSTRAINT "consent_forms_previous_fk" FOREIGN KEY ("school_id","previous_form_id") REFERENCES "public"."consent_forms"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_form_fk" FOREIGN KEY ("school_id","form_id") REFERENCES "public"."consent_forms"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_responses" ADD CONSTRAINT "consent_responses_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_responses" ADD CONSTRAINT "consent_responses_responded_by_users_id_fk" FOREIGN KEY ("responded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_responses" ADD CONSTRAINT "consent_responses_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."consent_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_requests_student_idx" ON "consent_requests" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "consent_responses_standing_unique" ON "consent_responses" USING btree ("request_id") WHERE "consent_responses"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_consent_form_fk" FOREIGN KEY ("school_id","consent_form_id") REFERENCES "public"."consent_forms"("school_id","id") ON DELETE no action ON UPDATE no action;