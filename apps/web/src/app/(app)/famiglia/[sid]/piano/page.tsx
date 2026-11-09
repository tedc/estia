'use client';

import { useParams } from 'next/navigation';
import { PlanView } from '@/components/plan-view';

/** PEI, PDP and PFI for the family: read, signed or acknowledged; the API decides who sees what. */
export default function FamilyPlanPage() {
  const { sid } = useParams<{ sid: string }>();
  return (
    <>
      <h1 className="title">Piani personalizzati</h1>
      <p className="subtitle">
        Documento riservato: lo vedono la famiglia, lo studente e i docenti della classe.
      </p>
      <PlanView studentId={sid} kinds={['pei', 'pdp', 'pfi', 'pfp']} />
    </>
  );
}
