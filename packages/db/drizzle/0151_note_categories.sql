CREATE TABLE "note_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"label" text NOT NULL,
	"base_kind" "note_kind" NOT NULL,
	"counts_for_risk" boolean DEFAULT false NOT NULL,
	"visible_to_family" boolean DEFAULT true NOT NULL,
	"position" smallint NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "note_categories_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "note_categories_label_check" CHECK (length("note_categories"."label") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "category_id" text;--> statement-breakpoint
ALTER TABLE "note_categories" ADD CONSTRAINT "note_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_category_fk" FOREIGN KEY ("school_id","category_id") REFERENCES "public"."note_categories"("school_id","id") ON DELETE no action ON UPDATE no action;