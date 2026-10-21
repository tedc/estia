CREATE TABLE "consent_guardian_answers" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"request_id" text NOT NULL,
	"guardian_id" text NOT NULL,
	"answer" "consent_answer" NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "consent_guardian_answers_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "consent_forms" ADD COLUMN "all_guardians" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "consent_guardian_answers" ADD CONSTRAINT "consent_guardian_answers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_guardian_answers" ADD CONSTRAINT "consent_guardian_answers_guardian_id_users_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_guardian_answers" ADD CONSTRAINT "consent_guardian_answers_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."consent_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "consent_guardian_answers_standing_unique" ON "consent_guardian_answers" USING btree ("request_id","guardian_id") WHERE "consent_guardian_answers"."cancelled_at" is null;