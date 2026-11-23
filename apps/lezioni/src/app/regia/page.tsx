import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegiaPage } from './regia-page';

export const metadata: Metadata = { title: 'Regia' };

export default function RegiaRoute() {
  return (
    <Suspense fallback={null}>
      <RegiaPage />
    </Suspense>
  );
}
