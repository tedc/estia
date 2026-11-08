CREATE TABLE "student_annual_minutes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"annual_minutes" integer NOT NULL,
	"reason" text NOT NULL,
	"reference" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_annual_minutes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_annual_minutes_minutes_check" CHECK ("student_annual_minutes"."annual_minutes" > 0),
	CONSTRAINT "student_annual_minutes_reason_check" CHECK (length("student_annual_minutes"."reason") between 1 and 40),
	CONSTRAINT "student_annual_minutes_reference_check" CHECK ("student_annual_minutes"."reference" is null or length("student_annual_minutes"."reference") <= 300)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "personal_minutes_reasons" text[] DEFAULT '{reduced_timetable,religion_opt_out,exemption,other}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "personal_minutes_reference_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_annual_minutes_student_idx" ON "student_annual_minutes" USING btree ("student_id","school_year_id");