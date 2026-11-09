ALTER TABLE "schools" ADD COLUMN "payment_creditor_name" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "payment_creditor_tax_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "payment_cbill_code" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "payment_creditor_info" text;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_payment_creditor_check" CHECK (("schools"."payment_creditor_tax_code" is null or "schools"."payment_creditor_tax_code" ~ '^[0-9]{11}$') and ("schools"."payment_cbill_code" is null or "schools"."payment_cbill_code" ~ '^[A-Z0-9]{5}$'));