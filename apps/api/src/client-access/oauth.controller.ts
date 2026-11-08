import { Body, Controller, Header, HttpCode, Post } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { type TokenRequest, TokenRequestSchema, TokenResponseSchema } from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { OAuthService } from './oauth.service';

/**
 * The token endpoint of a public client (RFC 6749 § 4.1.3, RFC 7636): no session and no school
 * header, the code says which school. JSON or `application/x-www-form-urlencoded`.
 */
@ApiTags('client-access')
@Controller('oauth')
export class OAuthController {
  constructor(private readonly oauth: OAuthService) {}

  @Post('token')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ schema: openApiSchema(TokenResponseSchema) })
  token(@Body(new ZodValidationPipe(TokenRequestSchema)) body: TokenRequest) {
    return this.oauth.exchange(body);
  }
}
