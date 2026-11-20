-- ORD-2: the school level (ordine di scuola) on the class, with the plesso as starting value.
-- Not only additive (decided by the human in ORD-1, 20/11/2026): the uniqueness of the classes
-- gains the school level, `level` becomes nullable for the infanzia only and its range depends
-- on the school level. Every class already there is of the superiori and keeps 1–5, so every
-- existing row satisfies the new constraints: nothing to fix before them (docs/rules/database.md
-- rule 10). No new table: the grants of 0003_core_rls.sql (table-level UPDATE) cover the columns.
CREATE TYPE "public"."school_level" AS ENUM('infanzia', 'primaria', 'secondaria_primo_grado', 'secondaria_secondo_grado', 'cpia_alfabetizzazione', 'cpia_primo_livello', 'adulti_secondo_livello');--> statement-breakpoint
-- The plesso may say its level (null = several levels or not said).
ALTER TABLE "campuses" ADD COLUMN "school_level" "school_level";--> statement-breakpoint
-- Every existing class becomes secondaria di secondo grado through the default.
ALTER TABLE "class_groups" ADD COLUMN "school_level" "school_level" DEFAULT 'secondaria_secondo_grado' NOT NULL;--> statement-breakpoint
-- A section of the infanzia has no year of course.
ALTER TABLE "class_groups" ALTER COLUMN "level" DROP NOT NULL;--> statement-breakpoint
-- Uniqueness: (school, year, level, section) becomes (school, year, school level, level,
-- section). The old key was stricter, so existing rows cannot collide. NULLS NOT DISTINCT keeps
-- two sections «A» of the infanzia (level null) of the same year from both existing (PG 15+).
ALTER TABLE "class_groups" DROP CONSTRAINT "class_groups_name_unique";--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_name_unique" UNIQUE NULLS NOT DISTINCT("school_id","school_year_id","school_level","level","section");--> statement-breakpoint
-- Years of course by school level (packages/domain/src/school-levels.ts › SCHOOL_LEVEL_YEARS):
-- infanzia none, primaria 1–5, media 1–3, superiori 1–5, CPIA alfabetizzazione 1–2 (A1, A2),
-- CPIA primo livello 1–2 (periods), adult second level 1–3 (periods). `level is not null` is
-- written out: a CHECK that is NULL passes (rule 9). A school level added later to the enum fails
-- this check until a migration gives it its range.
ALTER TABLE "class_groups" DROP CONSTRAINT "class_groups_level_check";--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_level_check" CHECK (("class_groups"."school_level" = 'infanzia' and "class_groups"."level" is null) or ("class_groups"."level" is not null and (
        ("class_groups"."school_level" in ('primaria', 'secondaria_secondo_grado') and "class_groups"."level" between 1 and 5)
        or ("class_groups"."school_level" = 'secondaria_primo_grado' and "class_groups"."level" between 1 and 3)
        or ("class_groups"."school_level" in ('cpia_alfabetizzazione', 'cpia_primo_livello') and "class_groups"."level" between 1 and 2)
        or ("class_groups"."school_level" = 'adulti_secondo_livello' and "class_groups"."level" between 1 and 3))));
