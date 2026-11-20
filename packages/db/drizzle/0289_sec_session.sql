ALTER TYPE "public"."notification_kind" ADD VALUE 'sign_in_lockout';--> statement-breakpoint
CREATE TABLE "auth_rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sign_in_failures" (
	"email" text PRIMARY KEY NOT NULL,
	"failures" integer NOT NULL,
	"last_failed_at" timestamp with time zone NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "author_name" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "author_name" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "session_idle_minutes" smallint DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "session_fresh_minutes" smallint DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sign_in_lockout_threshold" smallint DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sign_in_lockout_seconds" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sign_in_lockout_notice_roles" "role"[] DEFAULT '{secretary}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_session_settings_check" CHECK ("schools"."session_idle_minutes" between 5 and 720 and "schools"."session_fresh_minutes" between 1 and 240 and "schools"."sign_in_lockout_threshold" between 3 and 50 and "schools"."sign_in_lockout_seconds" between 10 and 3600);