ALTER TABLE "schools" ADD COLUMN "risk_absence_share" numeric(3, 2) DEFAULT '0.15' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "risk_grade_drop" numeric(3, 1) DEFAULT '1' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "risk_disciplinary_notes" smallint DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "risk_insufficient_subjects" smallint DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "civic_education_minutes" smallint DEFAULT 1980 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "orientation_minutes" smallint DEFAULT 1800 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_risk_check" CHECK ("schools"."risk_absence_share" > 0 and "schools"."risk_absence_share" <= 1 and "schools"."risk_grade_drop" > 0 and "schools"."risk_disciplinary_notes" > 0 and "schools"."risk_insufficient_subjects" > 0);--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_hours_check" CHECK ("schools"."civic_education_minutes" >= 0 and "schools"."orientation_minutes" >= 0);--> statement-breakpoint
-- Criteria the presidenza sets from the API (apps/api/src/school-settings/).
GRANT UPDATE (grade_proposal_threshold, max_debt_subjects, convocation_notice_days,
  students_per_companion, risk_absence_share, risk_grade_drop, risk_disciplinary_notes,
  risk_insufficient_subjects, civic_education_minutes, orientation_minutes) ON schools TO registro_app;
