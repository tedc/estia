ALTER TABLE "schools" ADD COLUMN "password_disabled_roles" "role"[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- The presidenza sets it from the API (POST /school/sign-in-settings).
GRANT UPDATE (password_disabled_roles) ON schools TO registro_app;
