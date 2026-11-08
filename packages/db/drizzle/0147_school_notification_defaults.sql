CREATE TABLE "school_notification_defaults" (
	"school_id" text NOT NULL,
	"kind" "notification_kind" NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"mode" "notification_mode" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_notification_defaults_school_id_kind_channel_pk" PRIMARY KEY("school_id","kind","channel")
);
--> statement-breakpoint
ALTER TABLE "school_notification_defaults" ADD CONSTRAINT "school_notification_defaults_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;