CREATE TABLE "api_clients" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"redirect_uris" text[] NOT NULL,
	"scopes" text[] NOT NULL,
	"created_by" text NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "api_clients_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "api_clients_name_check" CHECK (length("api_clients"."name") between 1 and 80),
	CONSTRAINT "api_clients_redirect_uris_check" CHECK (cardinality("api_clients"."redirect_uris") between 1 and 10),
	CONSTRAINT "api_clients_scopes_check" CHECK (cardinality("api_clients"."scopes") > 0 and "api_clients"."scopes" <@ '{assessments.read,grade_proposals.write}'::text[])
);
--> statement-breakpoint
CREATE TABLE "client_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text NOT NULL,
	"scopes" text[] NOT NULL,
	"sign_in_method" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"code_hash" text NOT NULL,
	"code_challenge" text NOT NULL,
	"code_expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"token_hash" text,
	"token_expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	CONSTRAINT "client_grants_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "client_grants_token_check" CHECK (("client_grants"."token_hash" is null) = ("client_grants"."used_at" is null) and ("client_grants"."token_hash" is null) = ("client_grants"."token_expires_at" is null)),
	CONSTRAINT "client_grants_revoked_check" CHECK (("client_grants"."revoked_at" is null) = ("client_grants"."revoked_by" is null))
);
--> statement-breakpoint
CREATE TABLE "grade_proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assessment_id" text NOT NULL,
	"student_id" text NOT NULL,
	"grant_id" text NOT NULL,
	"proposed_by" text NOT NULL,
	"written" text NOT NULL,
	"value" numeric(4, 2) NOT NULL,
	"comment" text,
	"points" numeric(6, 2),
	"max_points" numeric(6, 2),
	"grade_id" text,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "grade_proposals_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "grade_proposals_value_check" CHECK ("grade_proposals"."value" > 0),
	CONSTRAINT "grade_proposals_points_check" CHECK (("grade_proposals"."points" is null or ("grade_proposals"."max_points" is not null and "grade_proposals"."points" >= 0 and "grade_proposals"."points" <= "grade_proposals"."max_points")) and ("grade_proposals"."max_points" is null or "grade_proposals"."max_points" > 0)),
	CONSTRAINT "grade_proposals_confirmed_check" CHECK (("grade_proposals"."confirmed_at" is null) = ("grade_proposals"."grade_id" is null) and ("grade_proposals"."confirmed_at" is null) = ("grade_proposals"."confirmed_by" is null) and ("grade_proposals"."confirmed_at" is null or "grade_proposals"."cancelled_at" is null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "client_token_minutes" smallint DEFAULT 480 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "client_keep_points" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "api_clients" ADD CONSTRAINT "api_clients_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_clients" ADD CONSTRAINT "api_clients_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_grants" ADD CONSTRAINT "client_grants_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_grants" ADD CONSTRAINT "client_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_grants" ADD CONSTRAINT "client_grants_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_grants" ADD CONSTRAINT "client_grants_client_fk" FOREIGN KEY ("school_id","client_id") REFERENCES "public"."api_clients"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_assessment_fk" FOREIGN KEY ("school_id","assessment_id") REFERENCES "public"."assessments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_grant_fk" FOREIGN KEY ("school_id","grant_id") REFERENCES "public"."client_grants"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_proposals" ADD CONSTRAINT "grade_proposals_grade_fk" FOREIGN KEY ("school_id","grade_id") REFERENCES "public"."grades"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "client_grants_code_hash_unique" ON "client_grants" USING btree ("code_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "client_grants_token_hash_unique" ON "client_grants" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "client_grants_user_idx" ON "client_grants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "grade_proposals_assessment_idx" ON "grade_proposals" USING btree ("assessment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grade_proposals_pending_unique" ON "grade_proposals" USING btree ("school_id","assessment_id","student_id") WHERE "grade_proposals"."confirmed_at" is null and "grade_proposals"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_client_token_minutes_check" CHECK ("schools"."client_token_minutes" between 15 and 1440);