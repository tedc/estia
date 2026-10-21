CREATE TYPE "public"."protocol_direction" AS ENUM('incoming', 'outgoing', 'internal');--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'protocol_entry';--> statement-breakpoint
CREATE TABLE "protocol_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"parent_id" text,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "protocol_classes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "protocol_classes_code_check" CHECK ("protocol_classes"."code" ~ '^[IVXLC]+(\.[1-9][0-9]{0,2}){0,3}$'),
	CONSTRAINT "protocol_classes_title_check" CHECK (btrim("protocol_classes"."title") <> ''),
	CONSTRAINT "protocol_classes_parent_check" CHECK (("protocol_classes"."parent_id" is null) = ("protocol_classes"."code" !~ '\.'))
);
--> statement-breakpoint
CREATE TABLE "protocol_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"year" smallint NOT NULL,
	"number" integer NOT NULL,
	"registered_at" timestamp with time zone NOT NULL,
	"registered_by" text NOT NULL,
	"direction" "protocol_direction" NOT NULL,
	"correspondent" text NOT NULL,
	"subject" text NOT NULL,
	"class_id" text NOT NULL,
	"sender_reference" text,
	"sender_date" date,
	"document_sha256" text,
	"document_attachment_id" text,
	"circular_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	"cancellation_authorization" text,
	CONSTRAINT "protocol_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "protocol_entries_number_check" CHECK ("protocol_entries"."number" > 0),
	CONSTRAINT "protocol_entries_year_check" CHECK ("protocol_entries"."year" = extract(year from "protocol_entries"."registered_at" at time zone 'Europe/Rome')),
	CONSTRAINT "protocol_entries_correspondent_check" CHECK (btrim("protocol_entries"."correspondent") <> ''),
	CONSTRAINT "protocol_entries_subject_check" CHECK (btrim("protocol_entries"."subject") <> ''),
	CONSTRAINT "protocol_entries_sender_check" CHECK ("protocol_entries"."direction" = 'incoming' or ("protocol_entries"."sender_reference" is null and "protocol_entries"."sender_date" is null)),
	CONSTRAINT "protocol_entries_sha256_check" CHECK ("protocol_entries"."document_sha256" is null or "protocol_entries"."document_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "protocol_entries_attachment_check" CHECK ("protocol_entries"."document_attachment_id" is null or "protocol_entries"."document_sha256" is not null),
	CONSTRAINT "protocol_entries_authorization_check" CHECK (("protocol_entries"."cancelled_at" is null and "protocol_entries"."cancellation_authorization" is null) or ("protocol_entries"."cancelled_at" is not null and "protocol_entries"."cancellation_authorization" is not null and btrim("protocol_entries"."cancellation_authorization") <> ''))
);
--> statement-breakpoint
ALTER TABLE "protocol_classes" ADD CONSTRAINT "protocol_classes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_classes" ADD CONSTRAINT "protocol_classes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_classes" ADD CONSTRAINT "protocol_classes_parent_fk" FOREIGN KEY ("school_id","parent_id") REFERENCES "public"."protocol_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_registered_by_users_id_fk" FOREIGN KEY ("registered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."protocol_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_attachment_fk" FOREIGN KEY ("school_id","document_attachment_id") REFERENCES "public"."attachments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_circular_fk" FOREIGN KEY ("school_id","circular_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_classes_code_unique" ON "protocol_classes" USING btree ("school_id","code") WHERE "protocol_classes"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_entries_number_unique" ON "protocol_entries" USING btree ("school_id","year","number");--> statement-breakpoint
CREATE INDEX "protocol_entries_registered_at_idx" ON "protocol_entries" USING btree ("registered_at");