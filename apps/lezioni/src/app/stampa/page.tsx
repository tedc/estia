import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StampaPage } from './stampa-page';

export const metadata: Metadata = { title: 'Stampa' };

/** `/stampa/`: handout, outline and answer sheet of a lesson (LEZ-13). */
export default function StampaRoute() {
  return (
    <Suspense fallback={null}>
      <StampaPage />
    </Suspense>
  );
}
