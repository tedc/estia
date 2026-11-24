CREATE TABLE "class_exit_paper_vistos" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_event_id" text NOT NULL,
	"student_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "class_exit_paper_vistos_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "class_exit_visto_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "class_exit_visto_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "class_exit_without_visto" text DEFAULT 'refuse' NOT NULL;--> statement-breakpoint
ALTER TABLE "class_exit_paper_vistos" ADD CONSTRAINT "class_exit_paper_vistos_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_exit_paper_vistos" ADD CONSTRAINT "class_exit_paper_vistos_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_exit_paper_vistos" ADD CONSTRAINT "class_exit_paper_vistos_class_event_fk" FOREIGN KEY ("school_id","class_event_id") REFERENCES "public"."class_events"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_exit_paper_vistos" ADD CONSTRAINT "class_exit_paper_vistos_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "class_exit_paper_vistos_standing_unique" ON "class_exit_paper_vistos" USING btree ("school_id","class_event_id","student_id") WHERE "class_exit_paper_vistos"."cancelled_at" is null;