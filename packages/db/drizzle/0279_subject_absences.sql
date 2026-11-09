ALTER TABLE "schools" ADD COLUMN "subject_absence_whole_from_minutes" smallint;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "subject_absence_short_counts" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "report_card_subject_absences" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_subject_absence_whole_from_check" CHECK ("schools"."subject_absence_whole_from_minutes" is null or "schools"."subject_absence_whole_from_minutes" between 1 and 120);