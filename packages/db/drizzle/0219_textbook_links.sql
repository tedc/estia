CREATE TABLE "textbook_activation_codes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"adoption_id" text NOT NULL,
	"code" text NOT NULL,
	"saved_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "textbook_activation_codes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_activation_codes_code_check" CHECK (length(trim("textbook_activation_codes"."code")) between 1 and 100)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_families_see_recommended" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_activation_codes" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD COLUMN "digital_url" text;--> statement-breakpoint
ALTER TABLE "textbook_activation_codes" ADD CONSTRAINT "textbook_activation_codes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_activation_codes" ADD CONSTRAINT "textbook_activation_codes_saved_by_users_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_activation_codes" ADD CONSTRAINT "textbook_activation_codes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_activation_codes" ADD CONSTRAINT "textbook_activation_codes_adoption_fk" FOREIGN KEY ("school_id","adoption_id") REFERENCES "public"."textbook_adoptions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_activation_codes_unique" ON "textbook_activation_codes" USING btree ("student_id","adoption_id");--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_digital_url_check" CHECK ("textbook_adoptions"."digital_url" is null or ("textbook_adoptions"."digital_url" ~ '^https://' and length("textbook_adoptions"."digital_url") <= 500));