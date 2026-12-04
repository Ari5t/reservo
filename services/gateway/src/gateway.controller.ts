import { All, Controller, Get, Header, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { GatewayService } from './gateway.service.js';
import { buildOpenApi } from './openapi.js';
import type { Route } from './routes.js';
import { ROUTES } from './tokens.js';

@Controller()
export class OpenApiController {
  private readonly document: string;

  constructor(@Inject(ROUTES) routes: readonly Route[]) {
    this.document = JSON.stringify(buildOpenApi(routes));
  }

  @Get('openapi.json')
  @Header('content-type', 'application/json')
  openApi(): string {
    return this.document;
  }
}

/** Everything else goes through the gateway pipeline. Registered after OpenApiController. */
@Controller()
export class GatewayController {
  constructor(private readonly gateway: GatewayService) {}

  @All('{*path}')
  handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    return this.gateway.handle(req, res);
  }
}
