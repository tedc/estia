CREATE TABLE "adult_student_consents" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"record" boolean NOT NULL,
	"communications" boolean NOT NULL,
	"decided_by" text NOT NULL,
	CONSTRAINT "adult_student_consents_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "adult_students_choose" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "adult_student_consents" ADD CONSTRAINT "adult_student_consents_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adult_student_consents" ADD CONSTRAINT "adult_student_consents_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adult_student_consents" ADD CONSTRAINT "adult_student_consents_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adult_student_consents_student_idx" ON "adult_student_consents" USING btree ("student_id","created_at");