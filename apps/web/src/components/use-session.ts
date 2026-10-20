'use client';

import { type MeResponse, MeResponseSchema } from '@registro/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiRequestError, api } from '@/lib/api';
import { savedSchoolId } from '@/lib/school';

export interface SessionState {
  me: MeResponse | null;
  schoolId: string | null;
  error: string | null;
}

/**
 * Loads who is signed in; sends to /accedi without a session. With `needsSchool`, also requires a
 * chosen school the person can act in, otherwise back to the school picker.
 */
export function useSession({ needsSchool }: { needsSchool: boolean }): SessionState {
  const router = useRouter();
  const [state, setState] = useState<SessionState>({ me: null, schoolId: null, error: null });

  useEffect(() => {
    let active = true;
    api('/me', { schema: MeResponseSchema })
      .then((me) => {
        if (!active) return;
        const schoolId = savedSchoolId();
        const usable = me.schools.find(
          (s) => s.schoolId === schoolId && s.effectiveRoles.length > 0,
        );
        if (needsSchool && !usable) {
          router.replace('/');
          return;
        }
        setState({ me, schoolId: usable ? schoolId : null, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          router.replace('/accedi');
          return;
        }
        setState({
          me: null,
          schoolId: null,
          error: error instanceof Error ? error.message : 'Errore.',
        });
      });
    return () => {
      active = false;
    };
  }, [needsSchool, router]);

  return state;
}
