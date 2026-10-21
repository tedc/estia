'use client';

import { useParams } from 'next/navigation';
import { PlanView } from '@/components/plan-view';

/** PEI and PDP for the family: read only, decided by the API. */
export default function FamilyPlanPage() {
  const { sid } = useParams<{ sid: string }>();
  return (
    <>
      <h1 className="title">PEI e PDP</h1>
      <p className="subtitle">
        Documento riservato: lo vedono la famiglia e i docenti della classe.
      </p>
      <PlanView studentId={sid} />
    </>
  );
}
