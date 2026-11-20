CREATE TYPE "public"."document_template_scope" AS ENUM('teaching', 'class', 'person', 'project', 'trip', 'department', 'campus', 'school');--> statement-breakpoint
CREATE TABLE "document_template_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"template_id" text NOT NULL,
	"version" smallint NOT NULL,
	"definition" jsonb NOT NULL,
	"filled_by" text[] NOT NULL,
	"recipients" jsonb NOT NULL,
	"signatures" text[] DEFAULT '{}' NOT NULL,
	"channel" text DEFAULT 'register' NOT NULL,
	"protocol" boolean DEFAULT false NOT NULL,
	"albo" boolean DEFAULT false NOT NULL,
	"visibility" text DEFAULT 'author_and_recipients' NOT NULL,
	"deadline" jsonb DEFAULT '{"kind":"none"}'::jsonb NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "document_template_versions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "document_template_versions_unique" UNIQUE("school_id","template_id","version"),
	CONSTRAINT "document_template_versions_version_check" CHECK ("document_template_versions"."version" > 0),
	CONSTRAINT "document_template_versions_json_check" CHECK (jsonb_typeof("document_template_versions"."definition") = 'object' and jsonb_typeof("document_template_versions"."recipients") = 'array' and jsonb_typeof("document_template_versions"."deadline") = 'object'),
	CONSTRAINT "document_template_versions_filled_by_check" CHECK (cardinality("document_template_versions"."filled_by") > 0),
	CONSTRAINT "document_template_versions_albo_check" CHECK (not "document_template_versions"."albo" or "document_template_versions"."protocol")
);
--> statement-breakpoint
CREATE TABLE "document_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"scope" "document_template_scope" NOT NULL,
	"school_orders" text[] DEFAULT '{}' NOT NULL,
	"course_ids" text[] DEFAULT '{}' NOT NULL,
	"class_levels" smallint[] DEFAULT '{}' NOT NULL,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "document_templates_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "document_templates_name_check" CHECK (length(btrim("document_templates"."name")) between 1 and 200),
	CONSTRAINT "document_templates_retired_check" CHECK (("document_templates"."cancelled_at" is null and "document_templates"."cancelled_by" is null and "document_templates"."cancellation_reason" is null) or ("document_templates"."cancelled_at" is not null and "document_templates"."cancelled_by" is not null and "document_templates"."cancellation_reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "document_template_versions" ADD CONSTRAINT "document_template_versions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_template_versions" ADD CONSTRAINT "document_template_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_template_versions" ADD CONSTRAINT "document_template_versions_template_fk" FOREIGN KEY ("school_id","template_id") REFERENCES "public"."document_templates"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_template_versions_template_idx" ON "document_template_versions" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_templates_active_name_unique" ON "document_templates" USING btree ("school_id",lower(btrim("name"))) WHERE "document_templates"."cancelled_at" is null;