-- SEC-12 and SEC-20, all additive: the daily caps of the public MAD form (school parameters with
-- defaults), the notice to the earlier address when another one uses the same codice fiscale
-- (mad_mails kind tax_code_reused), the office warned of a cap (notification kind mad_limit), and
-- push subscriptions ended because the person has no membership in force (access_ended).
ALTER TYPE "public"."notification_kind" ADD VALUE 'mad_limit';--> statement-breakpoint
ALTER TABLE "mad_mails" DROP CONSTRAINT "mad_mails_kind_check";--> statement-breakpoint
ALTER TABLE "push_subscriptions" DROP CONSTRAINT "push_subscriptions_revoked_check";--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_daily_submissions" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_daily_upload_kb" integer DEFAULT 204800 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_daily_protocol_entries" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_curriculum_max_kb" integer DEFAULT 5120 NOT NULL;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_kind_check" CHECK ("mad_mails"."kind" in ('confirmation', 'receipt', 'convocation', 'tax_code_reused'));--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_revoked_check" CHECK (("push_subscriptions"."revoked_at" is null and "push_subscriptions"."revoked_reason" is null) or ("push_subscriptions"."revoked_at" is not null and "push_subscriptions"."revoked_reason" is not null and "push_subscriptions"."revoked_reason" in ('user', 'expired', 'replaced', 'access_ended')));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_mad_limits_check" CHECK ("schools"."mad_daily_submissions" between 1 and 10000 and "schools"."mad_daily_upload_kb" between 16 and 10000000 and "schools"."mad_daily_protocol_entries" between 1 and 10000 and "schools"."mad_curriculum_max_kb" between 16 and 51200);