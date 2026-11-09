ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'consent_paper_answer';--> statement-breakpoint
CREATE TABLE "consent_paper_answers" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"response_id" text NOT NULL,
	"request_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"signer" text NOT NULL,
	"guardian_id" text,
	"second_guardian_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "consent_paper_answers_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "consent_paper_answers_signer_check" CHECK (("consent_paper_answers"."signer" = 'self' and "consent_paper_answers"."guardian_id" is null and "consent_paper_answers"."second_guardian_id" is null) or ("consent_paper_answers"."signer" = 'guardian' and "consent_paper_answers"."guardian_id" is not null and "consent_paper_answers"."second_guardian_id" is distinct from "consent_paper_answers"."guardian_id"))
);
--> statement-breakpoint
CREATE TABLE "trip_companion_commitments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"companion_id" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_companion_commitments_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "trip_companion_paper_commitments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"companion_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_companion_paper_commitments_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "consent_responses" DROP CONSTRAINT "consent_responses_role_check";--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "consent_answer_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "trip_companion_commitment" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "trip_approval_needs_commitment" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_guardian_id_users_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_second_guardian_id_users_id_fk" FOREIGN KEY ("second_guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_response_fk" FOREIGN KEY ("school_id","response_id") REFERENCES "public"."consent_responses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_paper_answers" ADD CONSTRAINT "consent_paper_answers_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."consent_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_commitments" ADD CONSTRAINT "trip_companion_commitments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_commitments" ADD CONSTRAINT "trip_companion_commitments_companion_fk" FOREIGN KEY ("school_id","companion_id") REFERENCES "public"."trip_companions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_paper_commitments" ADD CONSTRAINT "trip_companion_paper_commitments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_paper_commitments" ADD CONSTRAINT "trip_companion_paper_commitments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companion_paper_commitments" ADD CONSTRAINT "trip_companion_paper_commitments_companion_fk" FOREIGN KEY ("school_id","companion_id") REFERENCES "public"."trip_companions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "consent_paper_answers_standing_unique" ON "consent_paper_answers" USING btree ("school_id","response_id") WHERE "consent_paper_answers"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "consent_paper_answers_request_idx" ON "consent_paper_answers" USING btree ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_companion_commitments_standing_unique" ON "trip_companion_commitments" USING btree ("school_id","companion_id") WHERE "trip_companion_commitments"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "trip_companion_paper_commitments_standing_unique" ON "trip_companion_paper_commitments" USING btree ("school_id","companion_id") WHERE "trip_companion_paper_commitments"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "consent_responses" ADD CONSTRAINT "consent_responses_role_check" CHECK ("consent_responses"."respondent_role" in ('guardian', 'self', 'paper'));