CREATE TYPE "public"."signature_role" AS ENUM('curricular', 'lab_codocent', 'support', 'religion', 'substitute');--> statement-breakpoint
CREATE TABLE "homework_assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lesson_id" text NOT NULL,
	"due_on" date NOT NULL,
	"text" text NOT NULL,
	"assigned_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "homework_assignments_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "homework_assignments_text_check" CHECK (btrim("homework_assignments"."text") <> '')
);
--> statement-breakpoint
CREATE TABLE "substitutions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"teaching_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"substitute_id" text NOT NULL,
	"authorised_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "substitutions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "substitutions_slot_check" CHECK ("substitutions"."slot" between 1 and 12)
);
--> statement-breakpoint
-- Existing signatures get the role of the signer's teaching post in the class (the post of the
-- lesson's subject first), or curricular when none is found; then the column is required.
ALTER TABLE "lesson_signatures" ADD COLUMN "role" "signature_role";--> statement-breakpoint
UPDATE "lesson_signatures" s SET "role" = coalesce((
  SELECT t."kind"::text::"signature_role" FROM "teachings" t JOIN "lessons" l ON l."id" = s."lesson_id"
  WHERE t."school_id" = s."school_id" AND t."teacher_id" = s."teacher_id" AND t."class_group_id" = l."class_group_id"
  ORDER BY (t."subject_id" = l."subject_id") DESC, t."created_at" LIMIT 1
), 'curricular');--> statement-breakpoint
ALTER TABLE "lesson_signatures" ALTER COLUMN "role" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_signatures" ADD COLUMN "substitution_id" text;--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD CONSTRAINT "homework_assignments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD CONSTRAINT "homework_assignments_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD CONSTRAINT "homework_assignments_lesson_fk" FOREIGN KEY ("school_id","lesson_id") REFERENCES "public"."lessons"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_substitute_id_users_id_fk" FOREIGN KEY ("substitute_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_authorised_by_users_id_fk" FOREIGN KEY ("authorised_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "substitutions" ADD CONSTRAINT "substitutions_teaching_fk" FOREIGN KEY ("school_id","teaching_id","class_group_id") REFERENCES "public"."teachings"("school_id","id","class_group_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "homework_assignments_lesson_idx" ON "homework_assignments" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "homework_assignments_due_idx" ON "homework_assignments" USING btree ("due_on");--> statement-breakpoint
CREATE INDEX "substitutions_class_date_idx" ON "substitutions" USING btree ("class_group_id","date");--> statement-breakpoint
CREATE INDEX "substitutions_substitute_date_idx" ON "substitutions" USING btree ("substitute_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "substitutions_standing_unique" ON "substitutions" USING btree ("school_id","teaching_id","date","slot") WHERE "substitutions"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "lesson_signatures" ADD CONSTRAINT "lesson_signatures_substitution_fk" FOREIGN KEY ("school_id","substitution_id") REFERENCES "public"."substitutions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_signatures" ADD CONSTRAINT "lesson_signatures_substitution_check" CHECK (("lesson_signatures"."role" = 'substitute' and "lesson_signatures"."substitution_id" is not null) or ("lesson_signatures"."role" <> 'substitute' and "lesson_signatures"."substitution_id" is null));