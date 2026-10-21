'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PlanView } from '@/components/plan-view';
import { PageHead } from '@/components/ui';

/** PEI and PDP of a student, for the staff who may read or write them. */
export default function StudentPlanPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <>
      <PageHead
        crumbs={<Link href={`/studenti/${id}`}>Scheda studente</Link>}
        title="PEI e PDP"
        subtitle="Documento riservato: ogni lettura resta registrata."
      />
      <PlanView studentId={id} />
    </>
  );
}
