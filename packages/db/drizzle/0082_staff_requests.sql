CREATE TYPE "public"."staff_request_kind" AS ENUM('holiday', 'paid_permit', 'personal_permit', 'short_permit', 'law_104_permit', 'union_permit', 'leave', 'illness', 'strike');--> statement-breakpoint
CREATE TYPE "public"."staff_request_status" AS ENUM('pending', 'approved', 'rejected', 'recorded');--> statement-breakpoint
CREATE TABLE "staff_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applicant_id" text NOT NULL,
	"kind" "staff_request_kind" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"from_slot" smallint,
	"to_slot" smallint,
	"minutes" smallint,
	"reason" text,
	"certificate_protocol" text,
	"communication_id" text,
	"decider_role" "role" NOT NULL,
	"status" "staff_request_status" DEFAULT 'pending' NOT NULL,
	"protocol_entry_id" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"decision_reason" text,
	"decision_protocol_entry_id" text,
	"staff_absence_id" text,
	"hour_bank_entry_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_requests_dates_check" CHECK ("staff_requests"."ends_on" >= "staff_requests"."starts_on"),
	CONSTRAINT "staff_requests_slots_check" CHECK (("staff_requests"."from_slot" is null and "staff_requests"."to_slot" is null) or ("staff_requests"."from_slot" is not null and "staff_requests"."to_slot" is not null and "staff_requests"."from_slot" between 1 and 12 and "staff_requests"."from_slot" <= "staff_requests"."to_slot" and "staff_requests"."starts_on" = "staff_requests"."ends_on")),
	CONSTRAINT "staff_requests_minutes_check" CHECK (("staff_requests"."kind" = 'short_permit' and "staff_requests"."minutes" is not null and "staff_requests"."minutes" > 0 and "staff_requests"."from_slot" is not null) or ("staff_requests"."kind" <> 'short_permit' and "staff_requests"."minutes" is null)),
	CONSTRAINT "staff_requests_reason_check" CHECK ("staff_requests"."reason" is null or ("staff_requests"."kind" not in ('illness', 'law_104_permit') and btrim("staff_requests"."reason") <> '')),
	CONSTRAINT "staff_requests_certificate_check" CHECK ("staff_requests"."certificate_protocol" is null or ("staff_requests"."kind" = 'illness' and "staff_requests"."certificate_protocol" ~ '^[0-9A-Za-z-]{4,40}$')),
	CONSTRAINT "staff_requests_communication_check" CHECK ("staff_requests"."communication_id" is null or "staff_requests"."kind" = 'strike'),
	CONSTRAINT "staff_requests_decider_check" CHECK ("staff_requests"."decider_role" in ('principal', 'dsga')),
	CONSTRAINT "staff_requests_status_check" CHECK (("staff_requests"."kind" in ('illness', 'strike')) = ("staff_requests"."status" = 'recorded')),
	CONSTRAINT "staff_requests_decision_check" CHECK (("staff_requests"."status" in ('pending', 'recorded') and "staff_requests"."decided_by" is null and "staff_requests"."decided_at" is null and "staff_requests"."decision_reason" is null and "staff_requests"."decision_protocol_entry_id" is null)
        or ("staff_requests"."status" in ('approved', 'rejected') and "staff_requests"."decided_by" is not null and "staff_requests"."decided_at" is not null and "staff_requests"."decision_protocol_entry_id" is not null)),
	CONSTRAINT "staff_requests_rejection_check" CHECK ("staff_requests"."status" <> 'rejected' or ("staff_requests"."decision_reason" is not null and btrim("staff_requests"."decision_reason") <> '')),
	CONSTRAINT "staff_requests_absence_check" CHECK (("staff_requests"."status" in ('approved', 'recorded')) = ("staff_requests"."staff_absence_id" is not null)),
	CONSTRAINT "staff_requests_hour_bank_check" CHECK (("staff_requests"."status" = 'approved' and "staff_requests"."kind" = 'short_permit') = ("staff_requests"."hour_bank_entry_id" is not null)),
	CONSTRAINT "staff_requests_withdrawal_check" CHECK ("staff_requests"."cancelled_at" is null or "staff_requests"."status" = 'pending')
);
--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_applicant_id_users_id_fk" FOREIGN KEY ("applicant_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_communication_fk" FOREIGN KEY ("school_id","communication_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_protocol_fk" FOREIGN KEY ("school_id","decision_protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_absence_fk" FOREIGN KEY ("school_id","staff_absence_id") REFERENCES "public"."staff_absences"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_hour_bank_fk" FOREIGN KEY ("school_id","hour_bank_entry_id") REFERENCES "public"."hour_bank_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_requests_applicant_idx" ON "staff_requests" USING btree ("applicant_id");--> statement-breakpoint
CREATE INDEX "staff_requests_pending_idx" ON "staff_requests" USING btree ("decider_role") WHERE "staff_requests"."status" = 'pending';