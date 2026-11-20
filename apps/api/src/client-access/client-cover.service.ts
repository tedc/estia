import { Injectable } from '@nestjs/common';
import type { CoverDashboard } from '@registro/contracts';
import { PRESIDENZA_ROLES, requireAnyRole } from '../common/access';
import { CoverService } from '../cover/cover.service';
import { ClientActions } from './client-actions';
import { type ClientContext, requireScope } from './client-token.guard';

/**
 * «Supplenze» connected to the register (TOOL-2): the cover dashboard of a day, the same the
 * presidenza sees in the register (`CoverService.dashboardIn`, the school's criteria and types),
 * for the person who connected the tool and may see the dashboard. No reasons of the absences:
 * the dashboard has none. Nothing is assigned through the tool: the substitute is named in the
 * register by a person. Every reading is in audit_log with the tool.
 */
@Injectable()
export class ClientCoverService {
  constructor(
    private readonly actions: ClientActions,
    private readonly cover: CoverService,
  ) {}

  dashboard(ctx: ClientContext, date: string, campusId?: string): Promise<CoverDashboard> {
    requireScope(ctx, 'substitutions.read');
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.act(ctx, async (tx) => ({
      result: await this.cover.dashboardIn(tx, date, campusId),
      record: {
        action: 'client.cover.read',
        targetId: null,
        details: { date, campusId: campusId ?? null },
      },
    }));
  }
}
