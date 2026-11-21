CREATE TYPE "public"."delivery_audience" AS ENUM('teaching_teachers', 'class_coordinators', 'people', 'project_referents');--> statement-breakpoint
CREATE TABLE "delivery_campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"template_id" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"audience" "delivery_audience" NOT NULL,
	"class_group_ids" text[] DEFAULT '{}' NOT NULL,
	"person_ids" text[] DEFAULT '{}' NOT NULL,
	"deadline" date NOT NULL,
	"created_by" text NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "delivery_campaigns_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "delivery_campaigns_title_check" CHECK (length(btrim("delivery_campaigns"."title")) between 1 and 200),
	CONSTRAINT "delivery_campaigns_closed_check" CHECK (("delivery_campaigns"."closed_at" is null) = ("delivery_campaigns"."closed_by" is null)),
	CONSTRAINT "delivery_campaigns_cancelled_check" CHECK (("delivery_campaigns"."cancelled_at" is null and "delivery_campaigns"."cancelled_by" is null and "delivery_campaigns"."cancellation_reason" is null) or ("delivery_campaigns"."cancelled_at" is not null and "delivery_campaigns"."cancelled_by" is not null and "delivery_campaigns"."cancellation_reason" is not null)),
	CONSTRAINT "delivery_campaigns_final_check" CHECK ("delivery_campaigns"."closed_at" is null or "delivery_campaigns"."cancelled_at" is null)
);
--> statement-breakpoint
CREATE TABLE "delivery_paper_records" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"campaign_id" text NOT NULL,
	"object_id" text NOT NULL,
	"delivered_on" date NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "delivery_paper_records_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "delivery_paper_records_cancelled_check" CHECK (("delivery_paper_records"."cancelled_at" is null and "delivery_paper_records"."cancelled_by" is null and "delivery_paper_records"."cancellation_reason" is null) or ("delivery_paper_records"."cancelled_at" is not null and "delivery_paper_records"."cancelled_by" is not null and "delivery_paper_records"."cancellation_reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "delivery_campaigns" ADD CONSTRAINT "delivery_campaigns_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_campaigns" ADD CONSTRAINT "delivery_campaigns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_campaigns" ADD CONSTRAINT "delivery_campaigns_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_campaigns" ADD CONSTRAINT "delivery_campaigns_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_campaigns" ADD CONSTRAINT "delivery_campaigns_template_fk" FOREIGN KEY ("school_id","template_id") REFERENCES "public"."document_templates"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_paper_records" ADD CONSTRAINT "delivery_paper_records_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_paper_records" ADD CONSTRAINT "delivery_paper_records_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_paper_records" ADD CONSTRAINT "delivery_paper_records_campaign_fk" FOREIGN KEY ("school_id","campaign_id") REFERENCES "public"."delivery_campaigns"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_campaigns_template_idx" ON "delivery_campaigns" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_paper_records_standing_unique" ON "delivery_paper_records" USING btree ("school_id","campaign_id","object_id") WHERE "delivery_paper_records"."cancelled_at" is null;