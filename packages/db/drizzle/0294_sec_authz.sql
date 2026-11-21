ALTER TABLE "memberships" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "invited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "declined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_self_recording" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "register_override_roles" "role"[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_invitation_check" CHECK (("memberships"."accepted_at" is null and "memberships"."declined_at" is null) or ("memberships"."invited_at" is not null and ("memberships"."accepted_at" is null or "memberships"."declined_at" is null)));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_register_override_roles_check" CHECK ("schools"."register_override_roles" <@ '{secretary,dsga,admin_assistant_students}'::role[]);