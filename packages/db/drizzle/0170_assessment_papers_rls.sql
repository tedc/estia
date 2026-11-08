-- PRV-1: the paper of an assessment is shown to the class once, by its teacher or the
-- presidenza (POST /assessments/:id/release-papers, audited); never unset nor rewritten.
GRANT UPDATE (papers_released_at, papers_released_by) ON assessments TO registro_app;--> statement-breakpoint
-- The release is an act: once set, who released the paper and when never change.
CREATE FUNCTION registro_guard_papers_release() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.papers_released_at IS NOT NULL AND (
    NEW.papers_released_at IS DISTINCT FROM OLD.papers_released_at
    OR NEW.papers_released_by IS DISTINCT FROM OLD.papers_released_by
  ) THEN
    RAISE EXCEPTION 'papers already released' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_papers_release BEFORE UPDATE OF papers_released_at, papers_released_by
ON assessments FOR EACH ROW EXECUTE FUNCTION registro_guard_papers_release();--> statement-breakpoint
-- From when the paper may be shown, and whether the colleagues read it before: the school's
-- choice, changed by the presidenza (POST /school/assessment-paper-settings, audited).
GRANT UPDATE (assessment_paper_release, assessment_paper_class_teachers_read) ON schools TO registro_app;
