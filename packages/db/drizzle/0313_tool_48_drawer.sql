CREATE TYPE "public"."drawer_genre" AS ENUM('test_paper', 'lesson_deck', 'note', 'concept_map');--> statement-breakpoint
CREATE TABLE "drawer_given_papers" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"item_id" text NOT NULL,
	"version_id" text NOT NULL,
	"assessment_id" text NOT NULL,
	"attachment_id" text NOT NULL,
	"given_by" text NOT NULL,
	CONSTRAINT "drawer_given_papers_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "drawer_given_papers_attachment_unique" UNIQUE("school_id","attachment_id")
);
--> statement-breakpoint
CREATE TABLE "drawer_items" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"owner_id" text NOT NULL,
	"genre" "drawer_genre" NOT NULL,
	"title" text NOT NULL,
	"folder" text,
	"class_group_id" text,
	"class_level" smallint,
	"topics" text[] DEFAULT '{}' NOT NULL,
	"is_template" boolean DEFAULT false NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "drawer_items_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "drawer_items_title_check" CHECK (length(btrim("drawer_items"."title")) between 1 and 200),
	CONSTRAINT "drawer_items_folder_check" CHECK ("drawer_items"."folder" is null or length("drawer_items"."folder") between 1 and 700),
	CONSTRAINT "drawer_items_class_level_check" CHECK ("drawer_items"."class_level" is null or "drawer_items"."class_level" between 1 and 13),
	CONSTRAINT "drawer_items_topics_check" CHECK (cardinality("drawer_items"."topics") <= 30),
	CONSTRAINT "drawer_items_withdrawn_check" CHECK (("drawer_items"."cancelled_at" is null and "drawer_items"."cancelled_by" is null and "drawer_items"."cancellation_reason" is null) or ("drawer_items"."cancelled_at" is not null and "drawer_items"."cancelled_by" is not null and "drawer_items"."cancellation_reason" is not null))
);
--> statement-breakpoint
CREATE TABLE "drawer_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"item_id" text NOT NULL,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"content_version" integer NOT NULL,
	"sha256" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "drawer_versions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "drawer_versions_unique" UNIQUE("school_id","item_id","version"),
	CONSTRAINT "drawer_versions_item_id_unique" UNIQUE("school_id","item_id","id"),
	CONSTRAINT "drawer_versions_version_check" CHECK ("drawer_versions"."version" > 0 and "drawer_versions"."content_version" > 0),
	CONSTRAINT "drawer_versions_content_check" CHECK (jsonb_typeof("drawer_versions"."content") = 'object'),
	CONSTRAINT "drawer_versions_sha256_check" CHECK ("drawer_versions"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "drawer_versions_size_check" CHECK ("drawer_versions"."size_bytes" > 0)
);
--> statement-breakpoint
ALTER TABLE "drawer_given_papers" ADD CONSTRAINT "drawer_given_papers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_given_papers" ADD CONSTRAINT "drawer_given_papers_given_by_users_id_fk" FOREIGN KEY ("given_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_given_papers" ADD CONSTRAINT "drawer_given_papers_version_fk" FOREIGN KEY ("school_id","item_id","version_id") REFERENCES "public"."drawer_versions"("school_id","item_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_given_papers" ADD CONSTRAINT "drawer_given_papers_assessment_fk" FOREIGN KEY ("school_id","assessment_id") REFERENCES "public"."assessments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_given_papers" ADD CONSTRAINT "drawer_given_papers_attachment_fk" FOREIGN KEY ("school_id","attachment_id") REFERENCES "public"."attachments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_items" ADD CONSTRAINT "drawer_items_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_items" ADD CONSTRAINT "drawer_items_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_items" ADD CONSTRAINT "drawer_items_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_versions" ADD CONSTRAINT "drawer_versions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_versions" ADD CONSTRAINT "drawer_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawer_versions" ADD CONSTRAINT "drawer_versions_item_fk" FOREIGN KEY ("school_id","item_id") REFERENCES "public"."drawer_items"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "drawer_given_papers_item_idx" ON "drawer_given_papers" USING btree ("school_id","item_id");--> statement-breakpoint
CREATE INDEX "drawer_given_papers_assessment_idx" ON "drawer_given_papers" USING btree ("school_id","assessment_id");--> statement-breakpoint
CREATE INDEX "drawer_items_owner_idx" ON "drawer_items" USING btree ("school_id","owner_id");