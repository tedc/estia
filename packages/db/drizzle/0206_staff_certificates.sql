CREATE TYPE "public"."staff_certificate_form" AS ENUM('digital', 'paper');--> statement-breakpoint
CREATE TYPE "public"."staff_certificate_kind" AS ENUM('service', 'declaration');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'staff_certificate';--> statement-breakpoint
ALTER TYPE "public"."staff_request_kind" ADD VALUE 'certificate';--> statement-breakpoint
CREATE TABLE "staff_certificates" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"kind" "staff_certificate_kind" NOT NULL,
	"form" "staff_certificate_form" NOT NULL,
	"title" text NOT NULL,
	"purpose" text,
	"content" jsonb NOT NULL,
	"request_id" text,
	"protocol_entry_id" text NOT NULL,
	"storage_key" text,
	"document_sha256" text,
	"issued_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_certificates_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_certificates_title_check" CHECK (btrim("staff_certificates"."title") <> ''),
	CONSTRAINT "staff_certificates_content_check" CHECK (jsonb_typeof("staff_certificates"."content") = 'object'),
	CONSTRAINT "staff_certificates_form_check" CHECK (("staff_certificates"."form" = 'digital' and "staff_certificates"."storage_key" is not null and "staff_certificates"."document_sha256" ~ '^[0-9a-f]{64}$') or ("staff_certificates"."form" = 'paper' and "staff_certificates"."storage_key" is null and "staff_certificates"."document_sha256" is null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_certificate_policy" jsonb;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_certificates" ADD CONSTRAINT "staff_certificates_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."staff_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_certificates_user_idx" ON "staff_certificates" USING btree ("user_id");