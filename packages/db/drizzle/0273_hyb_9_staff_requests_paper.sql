ALTER TABLE "schools" ADD COLUMN "staff_request_submission" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_request_decision" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "channel" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "submitted_on" date;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "recorded_by" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_channel" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decided_on" date;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_recorded_by" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_recorded_by_users_id_fk" FOREIGN KEY ("decision_recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_channel_check" CHECK (("staff_requests"."channel" = 'register' and "staff_requests"."submitted_on" is null and "staff_requests"."recorded_by" is null)
        or ("staff_requests"."channel" = 'paper' and "staff_requests"."submitted_on" is not null and "staff_requests"."recorded_by" is not null));--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_channel_check" CHECK (("staff_requests"."decision_channel" is null and "staff_requests"."decided_on" is null and "staff_requests"."decision_recorded_by" is null)
        or ("staff_requests"."decision_channel" = 'register' and "staff_requests"."status" in ('approved', 'rejected') and "staff_requests"."decided_on" is null and "staff_requests"."decision_recorded_by" is null)
        or ("staff_requests"."decision_channel" = 'paper' and "staff_requests"."status" in ('approved', 'rejected') and "staff_requests"."decided_on" is not null and "staff_requests"."decision_recorded_by" is not null));