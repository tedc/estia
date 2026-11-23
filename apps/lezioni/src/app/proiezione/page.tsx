import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProjectionPage } from './projection-page';

export const metadata: Metadata = { title: 'Proiezione' };

export default function Projection() {
  return (
    <Suspense fallback={null}>
      <ProjectionPage />
    </Suspense>
  );
}
