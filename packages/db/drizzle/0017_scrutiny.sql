CREATE TABLE "scrutinies" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"period_id" text NOT NULL,
	"class_group_id" text NOT NULL,
	"is_final" boolean NOT NULL,
	"opened_by" text NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	CONSTRAINT "scrutinies_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutinies_period_class_unique" UNIQUE("school_id","period_id","class_group_id")
);
--> statement-breakpoint
CREATE TABLE "scrutiny_grades" (
	"school_id" text NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"average" numeric(4, 2),
	"proposed_grade" smallint,
	"updated_by" text,
	"updated_at" timestamp with time zone,
	CONSTRAINT "scrutiny_grades_scrutiny_id_student_id_subject_id_pk" PRIMARY KEY("scrutiny_id","student_id","subject_id"),
	CONSTRAINT "scrutiny_grades_grade_check" CHECK ("scrutiny_grades"."proposed_grade" is null or "scrutiny_grades"."proposed_grade" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "scrutiny_students" (
	"school_id" text NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"behaviour_grade" smallint,
	"final_average" numeric(4, 2),
	"credit" smallint,
	"updated_by" text,
	"updated_at" timestamp with time zone,
	CONSTRAINT "scrutiny_students_scrutiny_id_student_id_pk" PRIMARY KEY("scrutiny_id","student_id"),
	CONSTRAINT "scrutiny_students_behaviour_check" CHECK ("scrutiny_students"."behaviour_grade" is null or "scrutiny_students"."behaviour_grade" between 1 and 10),
	CONSTRAINT "scrutiny_students_credit_check" CHECK ("scrutiny_students"."credit" is null or "scrutiny_students"."credit" between 7 and 15)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "grade_proposal_threshold" numeric(3, 2) DEFAULT '0.5' NOT NULL;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_period_fk" FOREIGN KEY ("school_id","period_id") REFERENCES "public"."periods"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutinies" ADD CONSTRAINT "scrutinies_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_grades" ADD CONSTRAINT "scrutiny_grades_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_grades" ADD CONSTRAINT "scrutiny_grades_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_grades" ADD CONSTRAINT "scrutiny_grades_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_grades" ADD CONSTRAINT "scrutiny_grades_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_grades" ADD CONSTRAINT "scrutiny_grades_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD CONSTRAINT "scrutiny_students_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD CONSTRAINT "scrutiny_students_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD CONSTRAINT "scrutiny_students_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD CONSTRAINT "scrutiny_students_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_grade_proposal_threshold_check" CHECK ("schools"."grade_proposal_threshold" > 0 and "schools"."grade_proposal_threshold" <= 1);