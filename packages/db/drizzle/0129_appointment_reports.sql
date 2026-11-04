CREATE TABLE "appointment_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"appointment_id" text NOT NULL,
	"hours_done" integer,
	"activities" text NOT NULL,
	"due_cents" integer NOT NULL,
	"submitted_by" text NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"approved_cents" integer,
	"review_note" text,
	"paid_on" date,
	"paid_by" text,
	"payment_reference" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "appointment_reports_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "appointment_reports_activities_check" CHECK (btrim("appointment_reports"."activities") <> ''),
	CONSTRAINT "appointment_reports_hours_check" CHECK ("appointment_reports"."hours_done" is null or "appointment_reports"."hours_done" >= 0),
	CONSTRAINT "appointment_reports_review_check" CHECK (("appointment_reports"."reviewed_at" is null and "appointment_reports"."reviewed_by" is null and "appointment_reports"."approved_cents" is null and "appointment_reports"."review_note" is null) or ("appointment_reports"."reviewed_at" is not null and "appointment_reports"."reviewed_by" is not null and (("appointment_reports"."approved_cents" between 0 and "appointment_reports"."due_cents") or ("appointment_reports"."approved_cents" is null and "appointment_reports"."review_note" is not null and btrim("appointment_reports"."review_note") <> '')))),
	CONSTRAINT "appointment_reports_payment_check" CHECK (("appointment_reports"."paid_on" is null and "appointment_reports"."paid_by" is null and "appointment_reports"."payment_reference" is null) or ("appointment_reports"."paid_on" is not null and "appointment_reports"."paid_by" is not null and "appointment_reports"."approved_cents" is not null))
);
--> statement-breakpoint
ALTER TABLE "appointment_reports" ADD CONSTRAINT "appointment_reports_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_reports" ADD CONSTRAINT "appointment_reports_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_reports" ADD CONSTRAINT "appointment_reports_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_reports" ADD CONSTRAINT "appointment_reports_paid_by_users_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_reports" ADD CONSTRAINT "appointment_reports_appointment_fk" FOREIGN KEY ("school_id","appointment_id") REFERENCES "public"."staff_appointments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointment_reports_appointment_idx" ON "appointment_reports" USING btree ("appointment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_reports_live_idx" ON "appointment_reports" USING btree ("appointment_id") WHERE "appointment_reports"."cancelled_at" is null and not ("appointment_reports"."reviewed_at" is not null and "appointment_reports"."approved_cents" is null);