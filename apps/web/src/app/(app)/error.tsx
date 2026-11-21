'use client';

import { ErrorText } from '@/components/page-problems';

/** An unexpected failure of a signed-in page: inside the frame, the menu stays (A11Y-2). */
export default function SignedInError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorText retry={retry} />;
}
