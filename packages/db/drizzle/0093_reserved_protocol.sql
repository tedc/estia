ALTER TABLE "protocol_entries" ADD COLUMN "reserved" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD COLUMN "reserved_for" text[] DEFAULT '{}' NOT NULL;