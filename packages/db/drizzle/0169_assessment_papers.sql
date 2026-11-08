CREATE TYPE "public"."assessment_paper_release" AS ENUM('day_after', 'assessment_day', 'never');--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'assessment';--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "papers_released_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "papers_released_by" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "assessment_paper_release" "assessment_paper_release" DEFAULT 'day_after' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "assessment_paper_class_teachers_read" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_papers_released_by_users_id_fk" FOREIGN KEY ("papers_released_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_papers_released_check" CHECK (("assessments"."papers_released_at" is null) = ("assessments"."papers_released_by" is null));