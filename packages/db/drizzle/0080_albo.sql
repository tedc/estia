CREATE TYPE "public"."public_notice_kind" AS ENUM('decree', 'deliberation', 'call', 'ranking', 'award', 'other');--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'public_notice';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'transparency_item';--> statement-breakpoint
CREATE TABLE "public_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"year" smallint NOT NULL,
	"number" integer NOT NULL,
	"registered_at" timestamp with time zone NOT NULL,
	"published_by" text NOT NULL,
	"kind" "public_notice_kind" NOT NULL,
	"subject" text NOT NULL,
	"published_from" date NOT NULL,
	"published_until" date NOT NULL,
	"protocol_entry_id" text,
	"deliberation_id" text,
	"circular_id" text,
	"document_sha256" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "public_notices_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "public_notices_number_check" CHECK ("public_notices"."number" > 0),
	CONSTRAINT "public_notices_year_check" CHECK ("public_notices"."year" = extract(year from "public_notices"."registered_at" at time zone 'Europe/Rome')),
	CONSTRAINT "public_notices_subject_check" CHECK (btrim("public_notices"."subject") <> ''),
	CONSTRAINT "public_notices_period_check" CHECK ("public_notices"."published_until" >= "public_notices"."published_from"),
	CONSTRAINT "public_notices_sha256_check" CHECK ("public_notices"."document_sha256" is null or "public_notices"."document_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "transparency_items" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"section_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"url" text,
	"replaces_id" text,
	"published_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "transparency_items_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "transparency_items_title_check" CHECK (btrim("transparency_items"."title") <> ''),
	CONSTRAINT "transparency_items_url_check" CHECK ("transparency_items"."url" is null or "transparency_items"."url" ~ '^https?://')
);
--> statement-breakpoint
CREATE TABLE "transparency_sections" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"parent_id" text,
	"position" integer NOT NULL,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "transparency_sections_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "transparency_sections_slug_check" CHECK ("transparency_sections"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*){0,2}$'),
	CONSTRAINT "transparency_sections_title_check" CHECK (btrim("transparency_sections"."title") <> ''),
	CONSTRAINT "transparency_sections_parent_check" CHECK (("transparency_sections"."parent_id" is null) = (strpos("transparency_sections"."slug", '/') = 0))
);
--> statement-breakpoint
ALTER TABLE "public_notices" ADD CONSTRAINT "public_notices_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_notices" ADD CONSTRAINT "public_notices_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_notices" ADD CONSTRAINT "public_notices_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_notices" ADD CONSTRAINT "public_notices_deliberation_fk" FOREIGN KEY ("school_id","deliberation_id") REFERENCES "public"."deliberations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_notices" ADD CONSTRAINT "public_notices_circular_fk" FOREIGN KEY ("school_id","circular_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_items" ADD CONSTRAINT "transparency_items_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_items" ADD CONSTRAINT "transparency_items_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_items" ADD CONSTRAINT "transparency_items_section_fk" FOREIGN KEY ("school_id","section_id") REFERENCES "public"."transparency_sections"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_items" ADD CONSTRAINT "transparency_items_replaces_fk" FOREIGN KEY ("school_id","replaces_id") REFERENCES "public"."transparency_items"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_sections" ADD CONSTRAINT "transparency_sections_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_sections" ADD CONSTRAINT "transparency_sections_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_sections" ADD CONSTRAINT "transparency_sections_parent_fk" FOREIGN KEY ("school_id","parent_id") REFERENCES "public"."transparency_sections"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "public_notices_number_unique" ON "public_notices" USING btree ("school_id","year","number");--> statement-breakpoint
CREATE INDEX "public_notices_published_idx" ON "public_notices" USING btree ("school_id","published_from");--> statement-breakpoint
CREATE INDEX "transparency_items_section_idx" ON "transparency_items" USING btree ("section_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transparency_sections_slug_unique" ON "transparency_sections" USING btree ("school_id","slug") WHERE "transparency_sections"."cancelled_at" is null;