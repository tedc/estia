CREATE TABLE "student_athletes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"discipline" text NOT NULL,
	"level" text NOT NULL,
	"federation" text,
	"school_tutor_id" text NOT NULL,
	"sport_tutor_name" text NOT NULL,
	"sport_club" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_athletes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_athletes_text_check" CHECK (length("student_athletes"."discipline") between 1 and 120 and length("student_athletes"."level") between 1 and 200 and length("student_athletes"."sport_tutor_name") between 1 and 120 and length("student_athletes"."sport_club") between 1 and 160 and ("student_athletes"."federation" is null or length("student_athletes"."federation") <= 160))
);
--> statement-breakpoint
ALTER TABLE "schools" ALTER COLUMN "plan_sign_notice_kinds" SET DEFAULT '{pei,pdp,pfi,pfp}';--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "motive" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sport_levels" text[];--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sport_motive_requires_athlete" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "derogation_motives" text[] DEFAULT '{sport_competition}' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_school_tutor_id_users_id_fk" FOREIGN KEY ("school_tutor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_athletes_current_unique" ON "student_athletes" USING btree ("student_id","school_year_id") WHERE "student_athletes"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_motive_check" CHECK ("justifications"."motive" is null or "justifications"."motive" in ('sport_competition', 'sport_training'));