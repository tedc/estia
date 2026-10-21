CREATE TYPE "public"."document_kind" AS ENUM('work_plan', 'taught_programme', 'final_report', 'may_15_document');--> statement-breakpoint
CREATE TYPE "public"."document_status" AS ENUM('draft', 'submitted', 'approved');--> statement-breakpoint
CREATE TABLE "document_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"document_id" text NOT NULL,
	"version" smallint NOT NULL,
	"body" text NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "document_versions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "document_versions_unique" UNIQUE("document_id","version"),
	CONSTRAINT "document_versions_body_check" CHECK (btrim("document_versions"."body") <> '')
);
--> statement-breakpoint
CREATE TABLE "school_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "document_kind" NOT NULL,
	"teaching_id" text,
	"class_group_id" text NOT NULL,
	"status" "document_status" DEFAULT 'draft' NOT NULL,
	"created_by" text NOT NULL,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	"return_reason" text,
	CONSTRAINT "school_documents_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "school_documents_scope_check" CHECK (("school_documents"."kind" = 'may_15_document' and "school_documents"."teaching_id" is null) or ("school_documents"."kind" <> 'may_15_document' and "school_documents"."teaching_id" is not null)),
	CONSTRAINT "school_documents_approved_check" CHECK (("school_documents"."status" = 'approved') = ("school_documents"."approved_at" is not null and "school_documents"."approved_by" is not null))
);
--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_fk" FOREIGN KEY ("school_id","document_id") REFERENCES "public"."school_documents"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_teaching_fk" FOREIGN KEY ("school_id","teaching_id") REFERENCES "public"."teachings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_documents_class_idx" ON "school_documents" USING btree ("class_group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_documents_teaching_unique" ON "school_documents" USING btree ("kind","teaching_id") WHERE "school_documents"."teaching_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "school_documents_class_unique" ON "school_documents" USING btree ("kind","class_group_id") WHERE "school_documents"."teaching_id" is null;