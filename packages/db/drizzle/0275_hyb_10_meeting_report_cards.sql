ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'report_card_receipt';--> statement-breakpoint
CREATE TABLE "report_card_acknowledgements" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"acknowledged_by" text NOT NULL,
	CONSTRAINT "report_card_acknowledgements_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "report_card_paper_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"guardian_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "report_card_paper_receipts_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD COLUMN "booked_by" text;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD COLUMN "held_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD COLUMN "held_by" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_booking_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "report_card_receipt_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_acknowledged_by_users_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_guardian_id_users_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "report_card_acknowledgements_person_unique" ON "report_card_acknowledgements" USING btree ("school_id","scrutiny_id","student_id","acknowledged_by");--> statement-breakpoint
CREATE UNIQUE INDEX "report_card_paper_receipts_standing_unique" ON "report_card_paper_receipts" USING btree ("school_id","scrutiny_id","student_id") WHERE "report_card_paper_receipts"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD CONSTRAINT "meeting_bookings_booked_by_users_id_fk" FOREIGN KEY ("booked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD CONSTRAINT "meeting_bookings_held_by_users_id_fk" FOREIGN KEY ("held_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD CONSTRAINT "meeting_bookings_held_check" CHECK (("meeting_bookings"."held_at" is null) = ("meeting_bookings"."held_by" is null));