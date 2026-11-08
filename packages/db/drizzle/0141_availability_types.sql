CREATE TABLE "availability_types" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" smallint NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "availability_types_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "availability_types_name_check" CHECK (length("availability_types"."name") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_criteria" text[] DEFAULT '{support_for_support,same_campus,no_extra_cost,support_stays_in_class,teaches_class,same_section,availability_type,freed,owes_hours,at_school,fewest_substitutions}' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD COLUMN "type_id" text;--> statement-breakpoint
ALTER TABLE "availability_types" ADD CONSTRAINT "availability_types_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_availability" ADD CONSTRAINT "staff_availability_type_fk" FOREIGN KEY ("school_id","type_id") REFERENCES "public"."availability_types"("school_id","id") ON DELETE no action ON UPDATE no action;