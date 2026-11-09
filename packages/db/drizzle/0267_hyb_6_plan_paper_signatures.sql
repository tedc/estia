CREATE TABLE "student_plan_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"plan_id" text NOT NULL,
	"signer_role" text NOT NULL,
	"signer_user_id" text,
	"kind" "plan_signature_kind" NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_plan_paper_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_plan_paper_signatures_signer_check" CHECK (("student_plan_paper_signatures"."signer_role" = 'guardian' and "student_plan_paper_signatures"."signer_user_id" is not null) or ("student_plan_paper_signatures"."signer_role" = 'self' and "student_plan_paper_signatures"."signer_user_id" is null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pei" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pdp" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pfi" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_pfp" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_signature_quorum" text DEFAULT 'any' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_signer_user_id_users_id_fk" FOREIGN KEY ("signer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_paper_signatures" ADD CONSTRAINT "student_plan_paper_signatures_plan_fk" FOREIGN KEY ("school_id","plan_id") REFERENCES "public"."student_plans"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_plan_paper_signatures_standing_unique" ON "student_plan_paper_signatures" USING btree ("school_id","plan_id","signer_role",coalesce("signer_user_id", '')) WHERE "student_plan_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "student_plan_paper_signatures_plan_idx" ON "student_plan_paper_signatures" USING btree ("plan_id");--> statement-breakpoint
-- The register signature becomes cancellable: one STANDING signature per person and version
-- (the old constraint allowed one ever, so a mistaken signature could never be given again).
-- Looser than before, no row changes: every existing row is standing and was already unique.
ALTER TABLE "student_plan_signatures" DROP CONSTRAINT "student_plan_signatures_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "student_plan_signatures_standing_unique" ON "student_plan_signatures" USING btree ("plan_id","user_id") WHERE "student_plan_signatures"."cancelled_at" is null;