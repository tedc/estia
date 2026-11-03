CREATE TYPE "public"."appointment_status" AS ENUM('issued', 'accepted', 'declined');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'appointment';--> statement-breakpoint
CREATE TABLE "staff_appointments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"line_id" text NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"duties" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"basis" "compensation_basis" NOT NULL,
	"hours" integer,
	"hourly_rate_cents" integer,
	"amount_cents" integer NOT NULL,
	"respond_by" date NOT NULL,
	"assignment_kind" "staff_assignment_kind",
	"protocol_entry_id" text NOT NULL,
	"issued_by" text NOT NULL,
	"status" "appointment_status" DEFAULT 'issued' NOT NULL,
	"answered_at" timestamp with time zone,
	"decline_reason" text,
	"staff_assignment_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_appointments_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_appointments_title_check" CHECK (btrim("staff_appointments"."title") <> ''),
	CONSTRAINT "staff_appointments_dates_check" CHECK ("staff_appointments"."ends_on" >= "staff_appointments"."starts_on"),
	CONSTRAINT "staff_appointments_amount_check" CHECK (("staff_appointments"."basis" = 'hourly' and "staff_appointments"."hours" > 0 and "staff_appointments"."hourly_rate_cents" > 0 and "staff_appointments"."amount_cents" = "staff_appointments"."hours" * "staff_appointments"."hourly_rate_cents") or ("staff_appointments"."basis" = 'lump_sum' and "staff_appointments"."hours" is null and "staff_appointments"."hourly_rate_cents" is null and "staff_appointments"."amount_cents" > 0)),
	CONSTRAINT "staff_appointments_answer_check" CHECK (("staff_appointments"."status" = 'issued' and "staff_appointments"."answered_at" is null and "staff_appointments"."decline_reason" is null) or ("staff_appointments"."status" = 'accepted' and "staff_appointments"."answered_at" is not null and "staff_appointments"."decline_reason" is null) or ("staff_appointments"."status" = 'declined' and "staff_appointments"."answered_at" is not null and "staff_appointments"."decline_reason" is not null and btrim("staff_appointments"."decline_reason") <> '' and "staff_appointments"."staff_assignment_id" is null))
);
--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_line_fk" FOREIGN KEY ("school_id","line_id") REFERENCES "public"."compensation_lines"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_protocol_entry_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_appointments" ADD CONSTRAINT "staff_appointments_staff_assignment_fk" FOREIGN KEY ("school_id","staff_assignment_id") REFERENCES "public"."staff_assignments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_appointments_user_idx" ON "staff_appointments" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "staff_appointments_line_idx" ON "staff_appointments" USING btree ("line_id");