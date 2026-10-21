CREATE TYPE "public"."support_course_kind" AS ENUM('recovery_course', 'help_desk', 'enrichment');--> statement-breakpoint
CREATE TYPE "public"."support_outcome" AS ENUM('recovered', 'partially_recovered', 'not_recovered');--> statement-breakpoint
CREATE TABLE "support_attendance" (
	"school_id" text NOT NULL,
	"session_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"present" boolean NOT NULL,
	CONSTRAINT "support_attendance_session_id_enrollment_id_pk" PRIMARY KEY("session_id","enrollment_id")
);
--> statement-breakpoint
CREATE TABLE "support_courses" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "support_course_kind" NOT NULL,
	"subject_id" text,
	"title" text NOT NULL,
	"teacher_id" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"capacity" smallint,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "support_courses_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "support_courses_dates_check" CHECK ("support_courses"."ends_on" >= "support_courses"."starts_on"),
	CONSTRAINT "support_courses_capacity_check" CHECK ("support_courses"."capacity" is null or "support_courses"."capacity" > 0),
	CONSTRAINT "support_courses_subject_check" CHECK ("support_courses"."kind" = 'enrichment' or "support_courses"."subject_id" is not null),
	CONSTRAINT "support_courses_title_check" CHECK (btrim("support_courses"."title") <> '')
);
--> statement-breakpoint
CREATE TABLE "support_enrollments" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"course_id" text NOT NULL,
	"student_id" text NOT NULL,
	"debt_id" text,
	"enrolled_by" text NOT NULL,
	"outcome" "support_outcome",
	"outcome_note" text,
	"outcome_by" text,
	"outcome_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "support_enrollments_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "support_enrollments_outcome_check" CHECK (("support_enrollments"."outcome" is null and "support_enrollments"."outcome_by" is null and "support_enrollments"."outcome_at" is null) or ("support_enrollments"."outcome" is not null and "support_enrollments"."outcome_by" is not null and "support_enrollments"."outcome_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "support_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"course_id" text NOT NULL,
	"date" date NOT NULL,
	"duration_minutes" smallint NOT NULL,
	"topic" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "support_sessions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "support_sessions_duration_check" CHECK ("support_sessions"."duration_minutes" between 1 and 480),
	CONSTRAINT "support_sessions_topic_check" CHECK (btrim("support_sessions"."topic") <> '')
);
--> statement-breakpoint
ALTER TABLE "support_attendance" ADD CONSTRAINT "support_attendance_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_attendance" ADD CONSTRAINT "support_attendance_session_fk" FOREIGN KEY ("school_id","session_id") REFERENCES "public"."support_sessions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_attendance" ADD CONSTRAINT "support_attendance_enrollment_fk" FOREIGN KEY ("school_id","enrollment_id") REFERENCES "public"."support_enrollments"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_courses" ADD CONSTRAINT "support_courses_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_courses" ADD CONSTRAINT "support_courses_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_courses" ADD CONSTRAINT "support_courses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_courses" ADD CONSTRAINT "support_courses_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_courses" ADD CONSTRAINT "support_courses_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_enrollments" ADD CONSTRAINT "support_enrollments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_enrollments" ADD CONSTRAINT "support_enrollments_enrolled_by_users_id_fk" FOREIGN KEY ("enrolled_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_enrollments" ADD CONSTRAINT "support_enrollments_outcome_by_users_id_fk" FOREIGN KEY ("outcome_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_enrollments" ADD CONSTRAINT "support_enrollments_course_fk" FOREIGN KEY ("school_id","course_id") REFERENCES "public"."support_courses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_enrollments" ADD CONSTRAINT "support_enrollments_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_enrollments" ADD CONSTRAINT "support_enrollments_debt_fk" FOREIGN KEY ("school_id","debt_id") REFERENCES "public"."scrutiny_debts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_sessions" ADD CONSTRAINT "support_sessions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_sessions" ADD CONSTRAINT "support_sessions_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_sessions" ADD CONSTRAINT "support_sessions_course_fk" FOREIGN KEY ("school_id","course_id") REFERENCES "public"."support_courses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_courses_year_idx" ON "support_courses" USING btree ("school_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "support_enrollments_unique" ON "support_enrollments" USING btree ("course_id","student_id") WHERE "support_enrollments"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "support_enrollments_student_idx" ON "support_enrollments" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "support_sessions_course_idx" ON "support_sessions" USING btree ("course_id");