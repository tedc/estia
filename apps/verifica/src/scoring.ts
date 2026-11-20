import {
  buildVersion,
  type CorrectedPaper,
  type GradeScale,
  type PaperVersion,
  proposeGrade,
  scorePaper,
} from '@registro/test-paper';
import type { AssessmentWork } from './work';

/** Every corrected paper of the work with its points and the grade it proposes. */
export interface ScoredPaper {
  paper: CorrectedPaper;
  version: PaperVersion;
  points: number;
  maxPoints: number;
  complete: boolean;
  written: string;
  percent: number;
}

export function scoreAll(work: AssessmentWork, scale: GradeScale): ScoredPaper[] {
  return work.corrections.map((paper) => {
    const version = buildVersion(work.paper, paper);
    const score = scorePaper(version, paper);
    const grade = proposeGrade(score.points, score.maxPoints, work.grid, scale);
    return {
      paper,
      version,
      points: score.points,
      maxPoints: score.maxPoints,
      complete: score.complete,
      written: grade.written,
      percent: grade.percent,
    };
  });
}
