CREATE TYPE "public"."student_plan_kind" AS ENUM('pei', 'pdp');--> statement-breakpoint
CREATE TABLE "student_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "student_plan_kind" NOT NULL,
	"version" smallint NOT NULL,
	"sections" jsonb NOT NULL,
	"author_id" text NOT NULL,
	CONSTRAINT "student_plans_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_plans_version_unique" UNIQUE("school_id","student_id","school_year_id","kind","version"),
	CONSTRAINT "student_plans_version_check" CHECK ("student_plans"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "student_plans" ADD CONSTRAINT "student_plans_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plans" ADD CONSTRAINT "student_plans_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plans" ADD CONSTRAINT "student_plans_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plans" ADD CONSTRAINT "student_plans_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_plans_student_idx" ON "student_plans" USING btree ("student_id");