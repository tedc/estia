CREATE TYPE "public"."adult_guardian_access" AS ENUM('full', 'communications_only', 'none');--> statement-breakpoint
CREATE TABLE "pickup_delegations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"delegate_name" text NOT NULL,
	"identity_document" text NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	"granted_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "pickup_delegations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "pickup_delegations_dates_check" CHECK ("pickup_delegations"."valid_to" is null or "pickup_delegations"."valid_to" >= "pickup_delegations"."valid_from"),
	CONSTRAINT "pickup_delegations_names_check" CHECK (btrim("pickup_delegations"."delegate_name") <> '' and btrim("pickup_delegations"."identity_document") <> '')
);
--> statement-breakpoint
ALTER TABLE "guardianships" ADD COLUMN "access_denied" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "guardianships" ADD COLUMN "access_denied_reason" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "adult_guardian_access" "adult_guardian_access" DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "adult_guardians_can_justify" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pickup_delegations_student_idx" ON "pickup_delegations" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "guardianships" ADD CONSTRAINT "guardianships_access_denied_check" CHECK (not "guardianships"."access_denied" or ("guardianships"."access_denied_reason" is not null and btrim("guardianships"."access_denied_reason") <> ''));