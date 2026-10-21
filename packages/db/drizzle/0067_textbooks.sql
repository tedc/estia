CREATE TYPE "public"."adoption_kind" AS ENUM('new_adoption', 'confirmation');--> statement-breakpoint
CREATE TYPE "public"."adoption_status" AS ENUM('proposed', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "textbook_adoptions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"level" smallint NOT NULL,
	"section" text NOT NULL,
	"course_id" text,
	"subject_id" text NOT NULL,
	"kind" "adoption_kind" NOT NULL,
	"isbn" text NOT NULL,
	"title" text NOT NULL,
	"authors" text NOT NULL,
	"publisher" text NOT NULL,
	"price_cents" integer,
	"required" boolean DEFAULT true NOT NULL,
	"proposed_by" text NOT NULL,
	"status" "adoption_status" DEFAULT 'proposed' NOT NULL,
	"decided_on" date,
	"decision_reference" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_adoptions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_adoptions_level_check" CHECK ("textbook_adoptions"."level" between 1 and 5),
	CONSTRAINT "textbook_adoptions_isbn_check" CHECK ("textbook_adoptions"."isbn" ~ '^97[89][0-9]{10}$'),
	CONSTRAINT "textbook_adoptions_price_check" CHECK ("textbook_adoptions"."price_cents" is null or "textbook_adoptions"."price_cents" >= 0),
	CONSTRAINT "textbook_adoptions_decision_check" CHECK (("textbook_adoptions"."status" = 'proposed' and "textbook_adoptions"."decided_on" is null) or ("textbook_adoptions"."status" <> 'proposed' and "textbook_adoptions"."decided_on" is not null and "textbook_adoptions"."decision_reference" is not null and "textbook_adoptions"."decided_by" is not null))
);
--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_course_fk" FOREIGN KEY ("school_id","course_id") REFERENCES "public"."courses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "textbook_adoptions_year_idx" ON "textbook_adoptions" USING btree ("school_year_id","level","section");--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_adoptions_unique" ON "textbook_adoptions" USING btree ("school_year_id","level","section","subject_id","isbn") WHERE "textbook_adoptions"."cancelled_at" is null and "textbook_adoptions"."status" <> 'rejected';