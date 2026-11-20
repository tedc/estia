ALTER TYPE "public"."notification_kind" ADD VALUE 'account_notice';--> statement-breakpoint
CREATE TABLE "auth_two_factors" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_two_factors_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD COLUMN "password_invalidated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD COLUMN "second_factor" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "second_factor_roles" "role"[] DEFAULT '{principal,vice_principal,ds_collaborator,dsga,secretary,admin_assistant_students,admin_assistant_staff}' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "two_factor_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "auth_two_factors" ADD CONSTRAINT "auth_two_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- One SPID and one CIE identity per person (SEC-1). Links of before, if a person had two, keep the
-- most recent; the older is a sign-in link, not an act, and the next sign-in makes it again.
DELETE FROM "auth_accounts" a USING "auth_accounts" b
WHERE a."provider_id" IN ('spid', 'cie') AND a."provider_id" = b."provider_id"
  AND a."user_id" = b."user_id"
  AND (a."created_at", a."id") < (b."created_at", b."id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_one_identity_idx" ON "auth_accounts" USING btree ("user_id","provider_id") WHERE "auth_accounts"."provider_id" in ('spid', 'cie');