CREATE TABLE "mad_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"family_name" text NOT NULL,
	"given_name" text NOT NULL,
	"tax_code" text NOT NULL,
	"birth_date" date,
	"email" text NOT NULL,
	"phone" text,
	"posts" text[] NOT NULL,
	"qualifications" text NOT NULL,
	"experience" text,
	"declaration_text" text NOT NULL,
	"privacy_notice_text" text NOT NULL,
	"upload_key_hash" text NOT NULL,
	"confirm_by" timestamp with time zone NOT NULL,
	"confirm_token_hash" text,
	"confirmed_at" timestamp with time zone,
	"protocol_entry_id" text,
	"retain_until" date,
	"superseded_at" timestamp with time zone,
	"cv_filename" text,
	"cv_content_type" text,
	"cv_size_bytes" integer,
	"cv_sha256" text,
	"cv_storage_key" text,
	"erased_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "mad_applications_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "mad_applications_confirmed_check" CHECK (("mad_applications"."confirmed_at" is null) = ("mad_applications"."protocol_entry_id" is null) and ("mad_applications"."confirmed_at" is null) = ("mad_applications"."retain_until" is null)),
	CONSTRAINT "mad_applications_person_check" CHECK ("mad_applications"."erased_at" is not null or (btrim("mad_applications"."family_name") <> '' and btrim("mad_applications"."given_name") <> '' and "mad_applications"."tax_code" <> '' and "mad_applications"."email" <> '')),
	CONSTRAINT "mad_applications_posts_check" CHECK (cardinality("mad_applications"."posts") between 1 and 20),
	CONSTRAINT "mad_applications_cv_check" CHECK (("mad_applications"."cv_storage_key" is null) = ("mad_applications"."cv_sha256" is null) and ("mad_applications"."cv_sha256" is null or "mad_applications"."cv_sha256" ~ '^[0-9a-f]{64}$'))
);
--> statement-breakpoint
CREATE TABLE "mad_convocations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"application_id" text NOT NULL,
	"post" text NOT NULL,
	"employment_kind" "employment_kind" NOT NULL,
	"weekly_minutes" smallint NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"respond_by" timestamp with time zone NOT NULL,
	"convoked_by" text NOT NULL,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	"answer_note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "mad_convocations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "mad_convocations_dates_check" CHECK ("mad_convocations"."ends_on" >= "mad_convocations"."starts_on"),
	CONSTRAINT "mad_convocations_minutes_check" CHECK ("mad_convocations"."weekly_minutes" between 60 and 3000),
	CONSTRAINT "mad_convocations_answer_check" CHECK (("mad_convocations"."answer" is null and "mad_convocations"."answered_at" is null) or ("mad_convocations"."answer" in ('accepted', 'refused') and "mad_convocations"."answered_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "mad_mails" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"application_id" text NOT NULL,
	"convocation_id" text,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "mad_mails_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "mad_mails_kind_check" CHECK ("mad_mails"."kind" in ('confirmation', 'receipt', 'convocation')),
	CONSTRAINT "mad_mails_status_check" CHECK ("mad_mails"."status" in ('pending', 'sent', 'failed')),
	CONSTRAINT "mad_mails_convocation_check" CHECK (("mad_mails"."kind" = 'convocation') = ("mad_mails"."convocation_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_open" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_retention_months" smallint DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_confirm_hours" smallint DEFAULT 48 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_response_hours" smallint DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_curriculum_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_phone_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_birth_date_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_order" text DEFAULT 'received' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_privacy_notice" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_declaration" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_protocol_class_code" text DEFAULT 'VII.1' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_registrar_id" text;--> statement-breakpoint
ALTER TABLE "mad_applications" ADD CONSTRAINT "mad_applications_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_applications" ADD CONSTRAINT "mad_applications_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_convoked_by_users_id_fk" FOREIGN KEY ("convoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_application_fk" FOREIGN KEY ("school_id","application_id") REFERENCES "public"."mad_applications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_application_fk" FOREIGN KEY ("school_id","application_id") REFERENCES "public"."mad_applications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_convocation_fk" FOREIGN KEY ("school_id","convocation_id") REFERENCES "public"."mad_convocations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mad_applications_tax_code_idx" ON "mad_applications" USING btree ("tax_code");--> statement-breakpoint
CREATE INDEX "mad_applications_posts_idx" ON "mad_applications" USING gin ("posts");--> statement-breakpoint
CREATE INDEX "mad_convocations_application_idx" ON "mad_convocations" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "mad_mails_pending_idx" ON "mad_mails" USING btree ("status") WHERE "mad_mails"."status" = 'pending';--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_mad_check" CHECK ("schools"."mad_retention_months" between 1 and 120 and "schools"."mad_confirm_hours" between 1 and 720 and "schools"."mad_response_hours" between 1 and 720 and "schools"."mad_order" in ('received', 'family_name'));