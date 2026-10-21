CREATE TYPE "public"."payment_purpose" AS ENUM('contribution', 'trip', 'insurance', 'other');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'payment';--> statement-breakpoint
CREATE TABLE "payment_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"class_group_id" text,
	"field_trip_id" text,
	"purpose" "payment_purpose" NOT NULL,
	"description" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"due_on" date NOT NULL,
	"gateway" text NOT NULL,
	"iuv" text NOT NULL,
	"notice_code" text NOT NULL,
	"created_by" text NOT NULL,
	"paid_at" timestamp with time zone,
	"payment_reference" text,
	"payment_recorded_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "payment_notices_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "payment_notices_amount_check" CHECK ("payment_notices"."amount_cents" > 0 and "payment_notices"."amount_cents" <= 1000000),
	CONSTRAINT "payment_notices_description_check" CHECK (btrim("payment_notices"."description") <> '' and char_length("payment_notices"."description") <= 140),
	CONSTRAINT "payment_notices_iuv_check" CHECK ("payment_notices"."iuv" ~ '^[0-9A-Za-z]{1,35}$'),
	CONSTRAINT "payment_notices_notice_code_check" CHECK ("payment_notices"."notice_code" ~ '^[0-9]{18}$'),
	CONSTRAINT "payment_notices_payment_check" CHECK (("payment_notices"."paid_at" is null and "payment_notices"."payment_reference" is null and "payment_notices"."payment_recorded_at" is null) or ("payment_notices"."paid_at" is not null and "payment_notices"."payment_reference" is not null and btrim("payment_notices"."payment_reference") <> '' and "payment_notices"."payment_recorded_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_notices" ADD CONSTRAINT "payment_notices_field_trip_fk" FOREIGN KEY ("school_id","field_trip_id") REFERENCES "public"."field_trips"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_notices_iuv_unique" ON "payment_notices" USING btree ("school_id","gateway","iuv");--> statement-breakpoint
CREATE INDEX "payment_notices_student_idx" ON "payment_notices" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "payment_notices_class_idx" ON "payment_notices" USING btree ("class_group_id");--> statement-breakpoint
CREATE INDEX "payment_notices_trip_idx" ON "payment_notices" USING btree ("field_trip_id");