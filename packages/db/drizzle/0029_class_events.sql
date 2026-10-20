CREATE TYPE "public"."class_event_kind" AS ENUM('class_assembly', 'strike', 'field_trip', 'evacuation_drill', 'communication_read', 'other');--> statement-breakpoint
CREATE TABLE "class_events" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"kind" "class_event_kind" NOT NULL,
	"from_slot" smallint,
	"to_slot" smallint,
	"note" text,
	"communication_id" text,
	"author_id" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "class_events_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "class_events_slots_check" CHECK (("class_events"."from_slot" is null and "class_events"."to_slot" is null) or ("class_events"."from_slot" is not null and "class_events"."to_slot" is not null and "class_events"."from_slot" between 1 and 12 and "class_events"."to_slot" between "class_events"."from_slot" and 12)),
	CONSTRAINT "class_events_communication_check" CHECK (("class_events"."kind" = 'communication_read') = ("class_events"."communication_id" is not null)),
	CONSTRAINT "class_events_note_check" CHECK ("class_events"."kind" <> 'other' or ("class_events"."note" is not null and btrim("class_events"."note") <> ''))
);
--> statement-breakpoint
ALTER TABLE "class_events" ADD CONSTRAINT "class_events_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_events" ADD CONSTRAINT "class_events_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_events" ADD CONSTRAINT "class_events_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_events" ADD CONSTRAINT "class_events_communication_fk" FOREIGN KEY ("school_id","communication_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "class_events_class_date_idx" ON "class_events" USING btree ("class_group_id","date");--> statement-breakpoint
CREATE INDEX "class_events_communication_idx" ON "class_events" USING btree ("communication_id");