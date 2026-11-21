import { Injectable } from '@nestjs/common';
import type { Tool } from '@registro/contracts';
import { apiClients, clientGrants } from '@registro/db';
import {
  type ClientScope,
  mayGrantScopes,
  TOOL_KINDS,
  TOOL_SCOPES,
  type ToolKind,
  tokenState,
  toolHomeOf,
  toolKindOf,
} from '@registro/domain';
import { and, asc, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import type { SchoolContext } from '../school-context/school-context';

/**
 * The tools of this repository (docs/plans/2026-11-18-strumenti-separati.md): name and purpose as
 * the page «Strumenti» shows them. A tool the school adds has the name the school gave it.
 */
const CATALOGUE: Record<ToolKind, { name: string; purpose: string }> = {
  assessment: {
    name: 'Verifica',
    purpose:
      'Componi le verifiche, correggile e manda i voti al registro come proposte da confermare.',
  },
  substitutions: {
    name: 'Supplenze',
    purpose:
      'Copri le ore dei docenti assenti con i criteri della scuola e manda le supplenze al registro.',
  },
  timetable: {
    name: 'Orario',
    purpose:
      'Genera l’orario delle lezioni da classi, cattedre e desiderata e proponilo al registro.',
  },
};

const OTHER_PURPOSE = 'Uno strumento che la scuola ha registrato per collegarlo al registro.';

/**
 * The page «Strumenti» of the register (TOOL-3): every tool of the school, with what it is for,
 * where it opens, whether the school registered it and the person's own accesses to revoke. The
 * list is a datum of the register: the tools of the repository, then those the school added.
 */
@Injectable()
export class ToolsService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext): Promise<Tool[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const clients = await tx
        .select()
        .from(apiClients)
        .where(isNull(apiClients.archivedAt))
        .orderBy(asc(apiClients.name));
      const grants = await tx
        .select()
        .from(clientGrants)
        .where(and(eq(clientGrants.userId, ctx.userId), isNotNull(clientGrants.usedAt)))
        .orderBy(desc(clientGrants.createdAt));
      const now = new Date();
      const mayConnect = (scopes: readonly ClientScope[]) =>
        mayGrantScopes(ctx.effectiveRoles, scopes);

      const registered = clients.map((client) => {
        const scopes = client.scopes as ClientScope[];
        const kind = toolKindOf(scopes);
        const home = client.redirectUris[0] ? toolHomeOf(client.redirectUris[0]) : null;
        return {
          kind: kind ?? ('other' as const),
          name: client.name,
          purpose: kind ? CATALOGUE[kind].purpose : OTHER_PURPOSE,
          clientId: client.id,
          openUrl: home,
          scopes,
          mayConnect: mayConnect(scopes),
          accesses: grants
            .filter((g) => g.clientId === client.id)
            .map((g) => ({
              grantId: g.id,
              scopes: g.scopes as ClientScope[],
              state: tokenState(g, now),
              expiresAt: g.tokenExpiresAt?.toISOString() ?? null,
              lastUsedAt: g.lastUsedAt?.toISOString() ?? null,
            }))
            .filter((a) => a.state === 'live'),
        };
      });
      // The tools of the repository the school has not registered yet: shown, to be asked for.
      const missing = TOOL_KINDS.filter((k) => !registered.some((t) => t.kind === k)).map(
        (kind) => ({
          kind,
          ...CATALOGUE[kind],
          clientId: null,
          openUrl: null,
          scopes: [],
          mayConnect: mayConnect(TOOL_SCOPES[kind]),
          accesses: [],
        }),
      );
      const order = (t: { kind: string }) => {
        const i = (TOOL_KINDS as readonly string[]).indexOf(t.kind);
        return i < 0 ? TOOL_KINDS.length : i;
      };
      return [...registered, ...missing].sort((a, b) => order(a) - order(b));
    });
  }
}
