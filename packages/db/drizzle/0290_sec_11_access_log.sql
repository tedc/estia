CREATE TABLE "access_log" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"event" text NOT NULL,
	"method" text,
	"email_hash" text,
	"ip_address" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "access_log_user_time_idx" ON "access_log" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_log_school_target_idx" ON "audit_log" USING btree ("school_id","target_id","occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_log_school_student_idx" ON "audit_log" USING btree ("school_id",("details" ->> 'studentId'),"occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_log_school_actor_idx" ON "audit_log" USING btree ("school_id","actor_id","occurred_at");