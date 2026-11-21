CREATE TABLE "grade_judgements" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"date" date NOT NULL,
	"kind" "grade_kind" NOT NULL,
	"judgement" text NOT NULL,
	"rank" smallint NOT NULL,
	"scale_size" smallint NOT NULL,
	"comment" text,
	"visible_to_family" boolean DEFAULT true NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "grade_judgements_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "grade_judgements_rank_check" CHECK ("grade_judgements"."scale_size" between 2 and 10 and "grade_judgements"."rank" between 1 and "grade_judgements"."scale_size"
        and btrim("grade_judgements"."judgement") <> '')
);
--> statement-breakpoint
ALTER TABLE "school_level_rules" ADD COLUMN "daily_evaluation" text;--> statement-breakpoint
ALTER TABLE "school_level_rules" ADD COLUMN "daily_judgement_scale" text[];--> statement-breakpoint
ALTER TABLE "school_level_rules" ADD COLUMN "family_daily_judgements" text;--> statement-breakpoint
ALTER TABLE "grade_judgements" ADD CONSTRAINT "grade_judgements_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_judgements" ADD CONSTRAINT "grade_judgements_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_judgements" ADD CONSTRAINT "grade_judgements_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_judgements" ADD CONSTRAINT "grade_judgements_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grade_judgements_student_subject_idx" ON "grade_judgements" USING btree ("student_id","subject_id");--> statement-breakpoint
ALTER TABLE "school_level_rules" ADD CONSTRAINT "school_level_rules_daily_check" CHECK (("school_level_rules"."daily_evaluation" is null or "school_level_rules"."daily_evaluation" in ('judgements', 'tenths'))
        and ("school_level_rules"."daily_judgement_scale" is null or cardinality("school_level_rules"."daily_judgement_scale") between 2 and 10)
        and ("school_level_rules"."family_daily_judgements" is null or "school_level_rules"."family_daily_judgements" in ('all', 'chosen', 'none')));