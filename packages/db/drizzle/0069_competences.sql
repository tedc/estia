CREATE TABLE "competence_certificates" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"class_group_id" text NOT NULL,
	"model_id" text NOT NULL,
	"levels" jsonb NOT NULL,
	"motivations" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"decided_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"issued_at" timestamp with time zone,
	"issued_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "competence_certificates_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "competence_certificates_issued_check" CHECK (("competence_certificates"."issued_at" is null) = ("competence_certificates"."issued_by" is null))
);
--> statement-breakpoint
CREATE TABLE "competence_models" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"reference" text NOT NULL,
	"definition" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "competence_models_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "competence_models_name_check" CHECK (btrim("competence_models"."name") <> '')
);
--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_certificates" ADD CONSTRAINT "competence_certificates_model_fk" FOREIGN KEY ("school_id","model_id") REFERENCES "public"."competence_models"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_models" ADD CONSTRAINT "competence_models_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competence_models" ADD CONSTRAINT "competence_models_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "competence_certificates_unique" ON "competence_certificates" USING btree ("student_id","school_year_id") WHERE "competence_certificates"."cancelled_at" is null;