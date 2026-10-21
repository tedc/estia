CREATE TYPE "public"."plan_approval_stage" AS ENUM('initial', 'interim_review', 'final_review');--> statement-breakpoint
CREATE TYPE "public"."plan_signature_kind" AS ENUM('acknowledged', 'signed');--> statement-breakpoint
ALTER TYPE "public"."body_kind" ADD VALUE 'glo';--> statement-breakpoint
ALTER TYPE "public"."student_plan_kind" ADD VALUE 'pfi';--> statement-breakpoint
CREATE TABLE "pfi_tutors" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"appointed_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "pfi_tutors_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "student_plan_approvals" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"plan_id" text NOT NULL,
	"stage" "plan_approval_stage" NOT NULL,
	"decided_on" date NOT NULL,
	"meeting_id" text,
	"approved_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_plan_approvals_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "student_plan_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"plan_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" "plan_signature_kind" NOT NULL,
	CONSTRAINT "student_plan_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_plan_signatures_unique" UNIQUE("plan_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD COLUMN "student_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pei_initial_due_on" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pei_interim_due_on" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pei_final_due_on" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pdp_initial_due_on" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pfi_initial_due_on" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pfi_final_due_on" text;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "vocational" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pfi_tutors" ADD CONSTRAINT "pfi_tutors_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pfi_tutors" ADD CONSTRAINT "pfi_tutors_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pfi_tutors" ADD CONSTRAINT "pfi_tutors_appointed_by_users_id_fk" FOREIGN KEY ("appointed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pfi_tutors" ADD CONSTRAINT "pfi_tutors_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pfi_tutors" ADD CONSTRAINT "pfi_tutors_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_approvals" ADD CONSTRAINT "student_plan_approvals_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_approvals" ADD CONSTRAINT "student_plan_approvals_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_approvals" ADD CONSTRAINT "student_plan_approvals_plan_fk" FOREIGN KEY ("school_id","plan_id") REFERENCES "public"."student_plans"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_approvals" ADD CONSTRAINT "student_plan_approvals_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD CONSTRAINT "student_plan_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD CONSTRAINT "student_plan_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD CONSTRAINT "student_plan_signatures_plan_fk" FOREIGN KEY ("school_id","plan_id") REFERENCES "public"."student_plans"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pfi_tutors_current_unique" ON "pfi_tutors" USING btree ("student_id","school_year_id") WHERE "pfi_tutors"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "student_plan_approvals_plan_unique" ON "student_plan_approvals" USING btree ("plan_id") WHERE "student_plan_approvals"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD CONSTRAINT "collegial_bodies_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collegial_bodies_student_unique" ON "collegial_bodies" USING btree ("school_year_id","student_id") WHERE "collegial_bodies"."student_id" is not null and "collegial_bodies"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD CONSTRAINT "collegial_bodies_student_check" CHECK (("collegial_bodies"."kind"::text = 'glo') = ("collegial_bodies"."student_id" is not null));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_plan_deadlines_check" CHECK (coalesce("schools"."pei_initial_due_on", '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and coalesce("schools"."pei_interim_due_on", '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and coalesce("schools"."pei_final_due_on", '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and coalesce("schools"."pdp_initial_due_on", '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and coalesce("schools"."pfi_initial_due_on", '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and coalesce("schools"."pfi_final_due_on", '01-01') ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');