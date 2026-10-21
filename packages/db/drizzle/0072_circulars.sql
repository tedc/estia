CREATE TYPE "public"."adhesion_choice" AS ENUM('join', 'not_join', 'undecided');--> statement-breakpoint
CREATE TYPE "public"."adhesion_kind" AS ENUM('strike', 'union_assembly', 'other');--> statement-breakpoint
CREATE TYPE "public"."communication_status" AS ENUM('draft', 'published');--> statement-breakpoint
ALTER TYPE "public"."communication_scope" ADD VALUE 'campus';--> statement-breakpoint
CREATE TABLE "communication_adhesions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"communication_id" text NOT NULL,
	"user_id" text NOT NULL,
	"choice" "adhesion_choice" NOT NULL,
	CONSTRAINT "communication_adhesions_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "campus_id" text;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "status" "communication_status" DEFAULT 'published' NOT NULL;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "school_year_id" text;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "number" integer;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "published_by" text;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "ack_due_on" date;--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "adhesion_kind" "adhesion_kind";--> statement-breakpoint
ALTER TABLE "communications" ADD COLUMN "adhesion_due_on" date;--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD CONSTRAINT "communication_adhesions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD CONSTRAINT "communication_adhesions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD CONSTRAINT "communication_adhesions_communication_fk" FOREIGN KEY ("school_id","communication_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD CONSTRAINT "communication_adhesions_recipient_fk" FOREIGN KEY ("communication_id","user_id") REFERENCES "public"."communication_recipients"("communication_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "communication_adhesions_communication_idx" ON "communication_adhesions" USING btree ("communication_id");--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "communications_number_unique" ON "communications" USING btree ("school_id","school_year_id","number");--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_campus_check" CHECK (("communications"."scope"::text = 'campus') = ("communications"."campus_id" is not null));--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_number_check" CHECK ("communications"."number" is null or ("communications"."number" > 0 and "communications"."status" = 'published' and "communications"."school_year_id" is not null and "communications"."published_at" is not null and "communications"."published_by" is not null));--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_draft_check" CHECK ("communications"."status" = 'published' or ("communications"."published_at" is null and "communications"."published_by" is null));--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_adhesion_check" CHECK ("communications"."adhesion_due_on" is null or "communications"."adhesion_kind" is not null);