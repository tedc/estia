'use client';

import { ErrorText } from '@/components/page-problems';

/** An unexpected failure of a page outside the register's frame, in Italian (A11Y-2). */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="signin" id="contenuto">
      <div className="signin-card">
        <ErrorText retry={retry} />
      </div>
    </main>
  );
}
