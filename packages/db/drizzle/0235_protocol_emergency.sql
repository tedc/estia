CREATE TABLE "protocol_emergency_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"register_id" text NOT NULL,
	"year" smallint NOT NULL,
	"number" integer NOT NULL,
	"registered_at" timestamp with time zone NOT NULL,
	"registered_by" text NOT NULL,
	"direction" "protocol_direction" NOT NULL,
	"correspondent" text NOT NULL,
	"subject" text NOT NULL,
	"class_id" text NOT NULL,
	"sender_reference" text,
	"sender_date" date,
	"document_sha256" text,
	CONSTRAINT "protocol_emergency_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "protocol_emergency_entries_number_check" CHECK ("protocol_emergency_entries"."number" > 0),
	CONSTRAINT "protocol_emergency_entries_correspondent_check" CHECK (btrim("protocol_emergency_entries"."correspondent") <> ''),
	CONSTRAINT "protocol_emergency_entries_subject_check" CHECK (btrim("protocol_emergency_entries"."subject") <> ''),
	CONSTRAINT "protocol_emergency_entries_sender_check" CHECK ("protocol_emergency_entries"."direction" = 'incoming' or ("protocol_emergency_entries"."sender_reference" is null and "protocol_emergency_entries"."sender_date" is null)),
	CONSTRAINT "protocol_emergency_entries_sha256_check" CHECK ("protocol_emergency_entries"."document_sha256" is null or "protocol_emergency_entries"."document_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "protocol_emergency_registers" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"year" smallint NOT NULL,
	"number" integer NOT NULL,
	"prefix" text NOT NULL,
	"numbering" text NOT NULL,
	"reason" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"opened_by" text NOT NULL,
	"ended_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	CONSTRAINT "protocol_emergency_registers_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "protocol_emergency_registers_number_check" CHECK ("protocol_emergency_registers"."number" > 0),
	CONSTRAINT "protocol_emergency_registers_year_check" CHECK ("protocol_emergency_registers"."year" = extract(year from "protocol_emergency_registers"."started_at" at time zone 'Europe/Rome')),
	CONSTRAINT "protocol_emergency_registers_prefix_check" CHECK ("protocol_emergency_registers"."prefix" ~ '^[A-Z][A-Z0-9]{0,5}$' and "protocol_emergency_registers"."numbering" in ('year', 'register')),
	CONSTRAINT "protocol_emergency_registers_reason_check" CHECK (btrim("protocol_emergency_registers"."reason") <> ''),
	CONSTRAINT "protocol_emergency_registers_closed_check" CHECK (("protocol_emergency_registers"."closed_at" is null and "protocol_emergency_registers"."closed_by" is null and "protocol_emergency_registers"."ended_at" is null) or ("protocol_emergency_registers"."closed_at" is not null and "protocol_emergency_registers"."closed_by" is not null and "protocol_emergency_registers"."ended_at" >= "protocol_emergency_registers"."started_at"))
);
--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD COLUMN "emergency_entry_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "emergency_protocol_prefix" text DEFAULT 'E' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "emergency_protocol_numbering" text DEFAULT 'year' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "emergency_protocol_openers" "role"[] DEFAULT '{principal}' NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol_emergency_entries" ADD CONSTRAINT "protocol_emergency_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_emergency_entries" ADD CONSTRAINT "protocol_emergency_entries_registered_by_users_id_fk" FOREIGN KEY ("registered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_emergency_entries" ADD CONSTRAINT "protocol_emergency_entries_register_fk" FOREIGN KEY ("school_id","register_id") REFERENCES "public"."protocol_emergency_registers"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_emergency_entries" ADD CONSTRAINT "protocol_emergency_entries_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."protocol_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_emergency_registers" ADD CONSTRAINT "protocol_emergency_registers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_emergency_registers" ADD CONSTRAINT "protocol_emergency_registers_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_emergency_registers" ADD CONSTRAINT "protocol_emergency_registers_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_emergency_entries_number_unique" ON "protocol_emergency_entries" USING btree ("register_id","number");--> statement-breakpoint
CREATE INDEX "protocol_emergency_entries_year_idx" ON "protocol_emergency_entries" USING btree ("school_id","year");--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_emergency_registers_number_unique" ON "protocol_emergency_registers" USING btree ("school_id","year","number");--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_emergency_registers_open_unique" ON "protocol_emergency_registers" USING btree ("school_id") WHERE "protocol_emergency_registers"."closed_at" is null;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_emergency_fk" FOREIGN KEY ("school_id","emergency_entry_id") REFERENCES "public"."protocol_emergency_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_entries_emergency_unique" ON "protocol_entries" USING btree ("emergency_entry_id") WHERE "protocol_entries"."emergency_entry_id" is not null;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_emergency_protocol_check" CHECK ("schools"."emergency_protocol_prefix" ~ '^[A-Z][A-Z0-9]{0,5}$' and "schools"."emergency_protocol_numbering" in ('year', 'register') and cardinality("schools"."emergency_protocol_openers") >= 1 and "schools"."emergency_protocol_openers" <@ '{principal,dsga}'::role[]);