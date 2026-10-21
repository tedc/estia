CREATE TYPE "public"."deferred_outcome" AS ENUM('admitted', 'not_admitted');--> statement-breakpoint
CREATE TYPE "public"."final_outcome" AS ENUM('admitted', 'not_admitted', 'suspended_judgement', 'year_not_valid');--> statement-breakpoint
CREATE TABLE "deferred_outcomes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"outcome" "deferred_outcome" NOT NULL,
	"motivation" text,
	"final_average" numeric(4, 2),
	"credit" smallint,
	"decided_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "deferred_outcomes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "deferred_outcomes_motivation_check" CHECK ("deferred_outcomes"."outcome" = 'admitted' or ("deferred_outcomes"."motivation" is not null and btrim("deferred_outcomes"."motivation") <> '')),
	CONSTRAINT "deferred_outcomes_credit_check" CHECK ("deferred_outcomes"."credit" is null or "deferred_outcomes"."credit" between 7 and 15)
);
--> statement-breakpoint
CREATE TABLE "recovery_results" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"debt_id" text NOT NULL,
	"held_on" date NOT NULL,
	"grade" smallint NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "recovery_results_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "recovery_results_grade_check" CHECK ("recovery_results"."grade" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "scrutiny_debts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"grade" smallint NOT NULL,
	"note" text,
	CONSTRAINT "scrutiny_debts_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutiny_debts_unique" UNIQUE("scrutiny_id","student_id","subject_id"),
	CONSTRAINT "scrutiny_debts_grade_check" CHECK ("scrutiny_debts"."grade" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "scrutiny_minutes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"version" smallint NOT NULL,
	"body" text NOT NULL,
	"created_by" text NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	CONSTRAINT "scrutiny_minutes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutiny_minutes_version_unique" UNIQUE("scrutiny_id","version"),
	CONSTRAINT "scrutiny_minutes_body_check" CHECK (btrim("scrutiny_minutes"."body") <> '')
);
--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD COLUMN "outcome" "final_outcome";--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD COLUMN "outcome_motivation" text;--> statement-breakpoint
ALTER TABLE "class_groups" ADD COLUMN "coordinator_id" text;--> statement-breakpoint
ALTER TABLE "deferred_outcomes" ADD CONSTRAINT "deferred_outcomes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deferred_outcomes" ADD CONSTRAINT "deferred_outcomes_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deferred_outcomes" ADD CONSTRAINT "deferred_outcomes_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deferred_outcomes" ADD CONSTRAINT "deferred_outcomes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_results" ADD CONSTRAINT "recovery_results_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_results" ADD CONSTRAINT "recovery_results_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_results" ADD CONSTRAINT "recovery_results_debt_fk" FOREIGN KEY ("school_id","debt_id") REFERENCES "public"."scrutiny_debts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_debts" ADD CONSTRAINT "scrutiny_debts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_debts" ADD CONSTRAINT "scrutiny_debts_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_debts" ADD CONSTRAINT "scrutiny_debts_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_debts" ADD CONSTRAINT "scrutiny_debts_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes" ADD CONSTRAINT "scrutiny_minutes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes" ADD CONSTRAINT "scrutiny_minutes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes" ADD CONSTRAINT "scrutiny_minutes_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes" ADD CONSTRAINT "scrutiny_minutes_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deferred_outcomes_unique" ON "deferred_outcomes" USING btree ("scrutiny_id","student_id") WHERE "deferred_outcomes"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "recovery_results_debt_unique" ON "recovery_results" USING btree ("debt_id") WHERE "recovery_results"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "scrutiny_debts_student_idx" ON "scrutiny_debts" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scrutiny_minutes_approved_unique" ON "scrutiny_minutes" USING btree ("scrutiny_id") WHERE "scrutiny_minutes"."approved_at" is not null;--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_coordinator_id_users_id_fk" FOREIGN KEY ("coordinator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;