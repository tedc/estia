import { UnauthorizedException } from '@nestjs/common';
import { type Id, isSecondFactor, isSignInMethod } from '@registro/domain';
import type { FastifyRequest } from 'fastify';
import type { Auth } from '../auth/auth';
import { toFetchHeaders } from '../auth/routes';
import type { SessionInfo } from './school-context';

/** The signed-in person, or 401. A session without a known sign-in method is not a session. */
export async function requireSession(auth: Auth, request: FastifyRequest): Promise<SessionInfo> {
  const result = await auth.api.getSession({ headers: toFetchHeaders(request.headers) });
  const method = result?.session.signInMethod;
  if (!result || !isSignInMethod(method)) {
    throw new UnauthorizedException({
      error: { code: 'not_signed_in', message: 'Accesso richiesto.' },
    });
  }
  return {
    userId: result.user.id as Id<'user'>,
    displayName: result.user.name,
    email: result.user.email,
    signInMethod: method,
    secondFactor:
      method === 'password' && isSecondFactor(result.session.secondFactor)
        ? result.session.secondFactor
        : null,
    twoFactorEnabled: Boolean((result.user as { twoFactorEnabled?: unknown }).twoFactorEnabled),
    sessionId: result.session.id,
    signedInAt: new Date(result.session.createdAt),
    lastUsedAt: new Date(result.session.updatedAt),
  };
}
