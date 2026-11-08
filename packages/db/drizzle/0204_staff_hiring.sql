CREATE TABLE "hiring_convocations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"post_id" text NOT NULL,
	"entry_id" text NOT NULL,
	"respond_by" timestamp with time zone NOT NULL,
	"convoked_by" text NOT NULL,
	"mail_status" text DEFAULT 'pending' NOT NULL,
	"mail_attempts" smallint DEFAULT 0 NOT NULL,
	"mail_sent_at" timestamp with time zone,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	"answer_note" text,
	"user_id" text,
	"contract_id" text,
	"protocol_entry_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hiring_convocations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_convocations_unique" UNIQUE("post_id","entry_id"),
	CONSTRAINT "hiring_convocations_mail_check" CHECK ("hiring_convocations"."mail_status" in ('pending', 'sent', 'failed')),
	CONSTRAINT "hiring_convocations_answer_check" CHECK (("hiring_convocations"."answer" is null and "hiring_convocations"."answered_at" is null) or ("hiring_convocations"."answer" in ('accepted', 'refused') and "hiring_convocations"."answered_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "hiring_post_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"post_id" text NOT NULL,
	"class_group_id" text NOT NULL,
	"subject_id" text NOT NULL,
	CONSTRAINT "hiring_post_classes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_post_classes_unique" UNIQUE("post_id","class_group_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "hiring_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ranking" text NOT NULL,
	"role" text NOT NULL,
	"employment_kind" "employment_kind" NOT NULL,
	"weekly_minutes" smallint NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text NOT NULL,
	"campus_id" text,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hiring_posts_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_posts_role_check" CHECK ("hiring_posts"."role" in ('teacher', 'technical_assistant', 'school_assistant', 'admin_assistant_students', 'admin_assistant_staff')),
	CONSTRAINT "hiring_posts_dates_check" CHECK ("hiring_posts"."ends_on" >= "hiring_posts"."starts_on"),
	CONSTRAINT "hiring_posts_weekly_minutes_check" CHECK ("hiring_posts"."weekly_minutes" between 60 and 3000)
);
--> statement-breakpoint
CREATE TABLE "hiring_ranking_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ranking" text NOT NULL,
	"band" smallint NOT NULL,
	"position" integer NOT NULL,
	"score" numeric(7, 2),
	"family_name" text NOT NULL,
	"given_name" text NOT NULL,
	"tax_code" text NOT NULL,
	"email" text NOT NULL,
	"imported_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hiring_ranking_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_ranking_entries_band_check" CHECK ("hiring_ranking_entries"."band" between 1 and 3),
	CONSTRAINT "hiring_ranking_entries_position_check" CHECK ("hiring_ranking_entries"."position" > 0)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_convoke_count" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_response_hours" smallint DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_exclude_refusals" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_offer_to_employed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_contact_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_convoked_by_users_id_fk" FOREIGN KEY ("convoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_post_fk" FOREIGN KEY ("school_id","post_id") REFERENCES "public"."hiring_posts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_entry_fk" FOREIGN KEY ("school_id","entry_id") REFERENCES "public"."hiring_ranking_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_contract_fk" FOREIGN KEY ("school_id","contract_id") REFERENCES "public"."staff_contracts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_post_fk" FOREIGN KEY ("school_id","post_id") REFERENCES "public"."hiring_posts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_class_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_posts" ADD CONSTRAINT "hiring_posts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_posts" ADD CONSTRAINT "hiring_posts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_posts" ADD CONSTRAINT "hiring_posts_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_ranking_entries" ADD CONSTRAINT "hiring_ranking_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_ranking_entries" ADD CONSTRAINT "hiring_ranking_entries_imported_by_users_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hiring_convocations_mail_idx" ON "hiring_convocations" USING btree ("mail_status") WHERE "hiring_convocations"."mail_status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "hiring_ranking_entries_place_unique" ON "hiring_ranking_entries" USING btree ("school_id","ranking","band","position") WHERE "hiring_ranking_entries"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "hiring_ranking_entries_tax_code_idx" ON "hiring_ranking_entries" USING btree ("tax_code");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_hiring_check" CHECK ("schools"."hiring_convoke_count" between 1 and 20 and "schools"."hiring_response_hours" between 1 and 168 and length("schools"."hiring_contact_note") <= 500);