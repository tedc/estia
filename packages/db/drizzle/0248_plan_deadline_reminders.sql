ALTER TYPE "public"."notification_kind" ADD VALUE 'plan_deadline';--> statement-breakpoint
CREATE TABLE "plan_deadline_reminders" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "student_plan_kind" NOT NULL,
	"stage" "plan_approval_stage" NOT NULL,
	"due_on" date NOT NULL,
	CONSTRAINT "plan_deadline_reminders_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "plan_deadline_reminders_unique" UNIQUE("school_id","student_id","school_year_id","kind","stage","due_on")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_reminder_days" smallint DEFAULT 14;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_reminder_to" text[] DEFAULT '{inclusion_referent,coordinator}' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_deadline_reminders" ADD CONSTRAINT "plan_deadline_reminders_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_deadline_reminders" ADD CONSTRAINT "plan_deadline_reminders_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_deadline_reminders" ADD CONSTRAINT "plan_deadline_reminders_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_plan_reminder_check" CHECK (("schools"."plan_reminder_days" is null or "schools"."plan_reminder_days" between 0 and 120) and "schools"."plan_reminder_to" <@ '{inclusion_referent,coordinator,pfi_tutor,principal}'::text[]);