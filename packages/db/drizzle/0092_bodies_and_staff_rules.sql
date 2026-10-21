ALTER TABLE "schools" ADD COLUMN "quorum_all_kinds" "body_kind"[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "tie_rule" text DEFAULT 'chair_prevails' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_holiday_days" smallint DEFAULT 32 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_personal_days" smallint DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_law104_days_per_month" smallint DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_short_permit_max_minutes" smallint DEFAULT 120 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_short_permit_minutes_per_year" smallint DEFAULT 1080 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_notice_days" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_tie_rule_check" CHECK ("schools"."tie_rule" in ('chair_prevails', 'rejected'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_limits_check" CHECK ("schools"."staff_holiday_days" >= 0 and "schools"."staff_personal_days" >= 0 and "schools"."staff_law104_days_per_month" >= 0 and "schools"."staff_short_permit_max_minutes" > 0 and "schools"."staff_short_permit_minutes_per_year" >= 0 and "schools"."staff_notice_days" >= 0);--> statement-breakpoint
-- Rules the presidenza sets from the API (apps/api/src/school-settings/).
GRANT UPDATE (quorum_all_kinds, tie_rule, staff_holiday_days, staff_personal_days,
  staff_law104_days_per_month, staff_short_permit_max_minutes, staff_short_permit_minutes_per_year,
  staff_notice_days) ON schools TO registro_app;
