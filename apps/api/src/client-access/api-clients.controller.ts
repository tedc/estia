import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiClientListSchema,
  type AuthorizeClient,
  AuthorizeClientSchema,
  ClientConsentSchema,
  ClientGrantListSchema,
  idOf,
  type SaveApiClient,
  SaveApiClientSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ApiClientsService } from './api-clients.service';

const clientId = new ZodValidationPipe(idOf('apiClient'));
const saveBody = new ZodValidationPipe(SaveApiClientSchema);
const consentQuery = new ZodValidationPipe(
  z.object({ redirectUri: z.string().min(1).max(500), scope: z.string().max(200).default('') }),
);

/**
 * External tools of the school (PRV-2), with the session of the register: the presidenza
 * registers them; the teacher consents on the page `/collega` and revokes from `/strumenti`.
 */
@ApiTags('client-access')
@Controller()
@UseGuards(SchoolContextGuard)
export class ApiClientsController {
  constructor(private readonly clients: ApiClientsService) {}

  @Get('api-clients')
  @ApiOkResponse({ schema: openApiSchema(ApiClientListSchema) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.clients.list(ctx);
  }

  @Post('api-clients')
  create(@CurrentSchool() ctx: SchoolContext, @Body(saveBody) body: SaveApiClient) {
    return this.clients.create(ctx, body);
  }

  @Get('api-clients/:id/consent')
  @ApiOkResponse({ schema: openApiSchema(ClientConsentSchema) })
  consent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', clientId) id: string,
    @Query(consentQuery) query: { redirectUri: string; scope: string },
  ) {
    return this.clients.consent(ctx, { clientId: id, ...query });
  }

  @Post('api-clients/:id')
  update(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', clientId) id: string,
    @Body(saveBody) body: SaveApiClient,
  ) {
    return this.clients.update(ctx, id, body);
  }

  @Post('api-clients/:id/archive')
  archive(@CurrentSchool() ctx: SchoolContext, @Param('id', clientId) id: string) {
    return this.clients.archive(ctx, id);
  }

  /** The teacher agrees: the code the consent page sends back to the tool. */
  @Post('client-grants/authorize')
  authorize(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AuthorizeClientSchema)) body: AuthorizeClient,
  ) {
    return this.clients.authorize(ctx, body);
  }

  @Get('client-grants')
  @ApiOkResponse({ schema: openApiSchema(ClientGrantListSchema) })
  grants(@CurrentSchool() ctx: SchoolContext) {
    return this.clients.grants(ctx);
  }

  @Post('client-grants/:id/revoke')
  revoke(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('clientGrant'))) id: string,
  ) {
    return this.clients.revoke(ctx, id);
  }
}
