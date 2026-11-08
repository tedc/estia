import {
  lessonSignatures,
  substitutionPaperSignatures,
  type TenantTransaction,
} from '@registro/db';
import {
  type SubstitutionProgress,
  type SubstitutionSignaturePolicy,
  substitutionProgress,
} from '@registro/domain';
import { and, inArray, isNull } from 'drizzle-orm';

/** What the register knows of the signatures of a substitution (SUB-7). */
export interface SignatureTrace {
  paperSignature: { id: string; recordedAt: string; recordedBy: string } | null;
  lessonSignedAt: string | null;
}

const none: SignatureTrace = { paperSignature: null, lessonSignedAt: null };

/**
 * The standing «firmato sul foglio» and the standing signature of the hour in the class register
 * of each substitution, in two queries for a whole list.
 */
export async function signatureTraces(
  tx: TenantTransaction,
  substitutionIds: readonly string[],
): Promise<(id: string) => SignatureTrace> {
  if (substitutionIds.length === 0) return () => none;
  const ids = [...new Set(substitutionIds)];
  const papers = await tx
    .select()
    .from(substitutionPaperSignatures)
    .where(
      and(
        inArray(substitutionPaperSignatures.substitutionId, ids),
        isNull(substitutionPaperSignatures.cancelledAt),
      ),
    );
  const signed = await tx
    .select({
      substitutionId: lessonSignatures.substitutionId,
      signedAt: lessonSignatures.signedAt,
    })
    .from(lessonSignatures)
    .where(
      and(inArray(lessonSignatures.substitutionId, ids), isNull(lessonSignatures.cancelledAt)),
    );
  return (id) => {
    const paper = papers.find((p) => p.substitutionId === id);
    const lesson = signed.find((l) => l.substitutionId === id);
    return {
      paperSignature: paper
        ? { id: paper.id, recordedAt: paper.createdAt.toISOString(), recordedBy: paper.recordedBy }
        : null,
      lessonSignedAt: lesson?.signedAt.toISOString() ?? null,
    };
  };
}

/** The trace with where the substitution stands under the school's choice. */
export function withProgress(
  trace: SignatureTrace,
  seenAt: Date | null,
  policy: SubstitutionSignaturePolicy,
): SignatureTrace & { progress: SubstitutionProgress } {
  return {
    ...trace,
    progress: substitutionProgress(
      {
        seenAt: seenAt?.toISOString() ?? null,
        paperSignedAt: trace.paperSignature?.recordedAt ?? null,
        lessonSignedAt: trace.lessonSignedAt,
      },
      policy,
    ),
  };
}
