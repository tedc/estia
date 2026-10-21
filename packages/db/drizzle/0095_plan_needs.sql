CREATE TABLE "student_plan_needs" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"kind" "student_plan_kind" NOT NULL,
	"basis" text NOT NULL,
	"recorded_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_plan_needs_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_plan_needs_basis_check" CHECK ("student_plan_needs"."basis" in ('l104_certification', 'dsa_diagnosis', 'other_special_needs')),
	CONSTRAINT "student_plan_needs_kind_check" CHECK ("student_plan_needs"."kind"::text in ('pei', 'pdp'))
);
--> statement-breakpoint
ALTER TABLE "student_plan_needs" ADD CONSTRAINT "student_plan_needs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_needs" ADD CONSTRAINT "student_plan_needs_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_plan_needs" ADD CONSTRAINT "student_plan_needs_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_plan_needs_unique" ON "student_plan_needs" USING btree ("student_id","kind") WHERE "student_plan_needs"."cancelled_at" is null;