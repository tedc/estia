CREATE TABLE "push_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	CONSTRAINT "push_subscriptions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "push_subscriptions_endpoint_check" CHECK ("push_subscriptions"."endpoint" like 'https://%' and length("push_subscriptions"."endpoint") <= 1024 and length("push_subscriptions"."p256dh") between 80 and 100 and length("push_subscriptions"."auth") between 16 and 32),
	CONSTRAINT "push_subscriptions_revoked_check" CHECK (("push_subscriptions"."revoked_at" is null and "push_subscriptions"."revoked_reason" is null) or ("push_subscriptions"."revoked_at" is not null and "push_subscriptions"."revoked_reason" is not null and "push_subscriptions"."revoked_reason" in ('user', 'expired', 'replaced')))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "push_detail" text DEFAULT 'kind' NOT NULL;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_live_endpoint_unique" ON "push_subscriptions" USING btree ("school_id","endpoint") WHERE "push_subscriptions"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_push_detail_check" CHECK ("schools"."push_detail" in ('kind', 'generic'));