CREATE TABLE "school_level_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_level" "school_level" NOT NULL,
	"judgement_scale" text[],
	"behaviour_scale" text[],
	"pass_mark" numeric(4, 2),
	"max_debt_subjects" smallint,
	"civic_education_minutes" smallint,
	"orientation_minutes" smallint,
	"students_per_companion" smallint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "school_level_rules_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "school_level_rules_level_unique" UNIQUE("school_id","school_level"),
	CONSTRAINT "school_level_rules_values_check" CHECK (("school_level_rules"."pass_mark" is null or "school_level_rules"."pass_mark" between 1 and 10)
        and ("school_level_rules"."max_debt_subjects" is null or "school_level_rules"."max_debt_subjects" between 0 and 14)
        and ("school_level_rules"."civic_education_minutes" is null or "school_level_rules"."civic_education_minutes" >= 0)
        and ("school_level_rules"."orientation_minutes" is null or "school_level_rules"."orientation_minutes" >= 0)
        and ("school_level_rules"."students_per_companion" is null or "school_level_rules"."students_per_companion" > 0)
        and ("school_level_rules"."judgement_scale" is null or cardinality("school_level_rules"."judgement_scale") between 2 and 10)
        and ("school_level_rules"."behaviour_scale" is null or cardinality("school_level_rules"."behaviour_scale") between 2 and 10))
);
--> statement-breakpoint
ALTER TABLE "school_level_rules" ADD CONSTRAINT "school_level_rules_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_level_rules" ADD CONSTRAINT "school_level_rules_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;