CREATE TYPE "public"."deliberation_link_kind" AS ENUM('justification', 'standing_permission', 'textbook_adoption', 'assessment_limits');--> statement-breakpoint
CREATE TYPE "public"."deliberation_outcome" AS ENUM('approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."vote_choice" AS ENUM('for', 'against', 'abstain');--> statement-breakpoint
CREATE TABLE "deliberation_links" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deliberation_id" text NOT NULL,
	"kind" "deliberation_link_kind" NOT NULL,
	"target_id" text NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "deliberation_links_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "deliberation_links_target_check" CHECK (btrim("deliberation_links"."target_id") <> '')
);
--> statement-breakpoint
CREATE TABLE "deliberations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"body_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"meeting_id" text NOT NULL,
	"agenda_item_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"members_count" smallint NOT NULL,
	"present_count" smallint NOT NULL,
	"votes_for" smallint NOT NULL,
	"votes_against" smallint NOT NULL,
	"abstentions" smallint NOT NULL,
	"chair_vote" "vote_choice",
	"decided_by_chair" boolean DEFAULT false NOT NULL,
	"outcome" "deliberation_outcome" NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "deliberations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "deliberations_number_unique" UNIQUE("body_id","number"),
	CONSTRAINT "deliberations_number_check" CHECK ("deliberations"."number" > 0),
	CONSTRAINT "deliberations_title_check" CHECK (btrim("deliberations"."title") <> ''),
	CONSTRAINT "deliberations_text_check" CHECK (btrim("deliberations"."text") <> ''),
	CONSTRAINT "deliberations_votes_check" CHECK ("deliberations"."votes_for" >= 0 and "deliberations"."votes_against" >= 0 and "deliberations"."abstentions" >= 0 and "deliberations"."votes_for" + "deliberations"."votes_against" + "deliberations"."abstentions" between 1 and "deliberations"."present_count" and "deliberations"."present_count" <= "deliberations"."members_count"),
	CONSTRAINT "deliberations_outcome_check" CHECK (("deliberations"."votes_for" > "deliberations"."votes_against" and "deliberations"."outcome" = 'approved') or ("deliberations"."votes_for" < "deliberations"."votes_against" and "deliberations"."outcome" = 'rejected') or ("deliberations"."votes_for" = "deliberations"."votes_against" and ("deliberations"."outcome" = 'rejected' or ("deliberations"."decided_by_chair" and "deliberations"."chair_vote" = 'for'))))
);
--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD COLUMN "decision_deliberation_id" text;--> statement-breakpoint
ALTER TABLE "deliberation_links" ADD CONSTRAINT "deliberation_links_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberation_links" ADD CONSTRAINT "deliberation_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberation_links" ADD CONSTRAINT "deliberation_links_deliberation_fk" FOREIGN KEY ("school_id","deliberation_id") REFERENCES "public"."deliberations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_body_fk" FOREIGN KEY ("school_id","body_id") REFERENCES "public"."collegial_bodies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_agenda_item_fk" FOREIGN KEY ("school_id","agenda_item_id") REFERENCES "public"."agenda_items"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deliberation_links_deliberation_idx" ON "deliberation_links" USING btree ("deliberation_id");--> statement-breakpoint
CREATE INDEX "deliberation_links_target_idx" ON "deliberation_links" USING btree ("kind","target_id");--> statement-breakpoint
CREATE INDEX "deliberations_meeting_idx" ON "deliberations" USING btree ("meeting_id");--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_deliberation_fk" FOREIGN KEY ("school_id","decision_deliberation_id") REFERENCES "public"."deliberations"("school_id","id") ON DELETE no action ON UPDATE no action;