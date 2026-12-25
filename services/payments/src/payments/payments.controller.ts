import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  type RawBodyRequest,
  UseGuards,
} from '@nestjs/common';
import {
  type PaymentQuery,
  paymentQuery,
  type PaymentStatsJson,
  staffRoles,
  type StatsQuery,
  statsQuery,
} from '@reservo/contracts';
import { type AuthenticatedRequest, BearerAuthGuard, Roles } from '@reservo/nest-auth';
import type { Request } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PaymentsService } from './payments.service.js';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** A client's own payment. Owners and operators get 403. */
  @Get()
  @UseGuards(BearerAuthGuard)
  @Roles('client')
  get(
    @Req() req: AuthenticatedRequest,
    @Query(new ZodValidationPipe(paymentQuery)) query: PaymentQuery,
  ) {
    return this.payments.get(req.auth.sub, query.bookingId);
  }

  /** Public: Stripe calls it. The signature over the raw body is the only authentication. */
  @Post('webhooks/stripe')
  @HttpCode(200)
  async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ) {
    await this.payments.handleWebhook(req.rawBody, signature);
    return { received: true };
  }
}

/** Platform-wide money. */
@Controller('admin/stats')
@UseGuards(BearerAuthGuard)
@Roles(...staffRoles)
export class AdminStatsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  stats(@Query(new ZodValidationPipe(statsQuery)) query: StatsQuery): Promise<PaymentStatsJson> {
    return this.payments.stats(query);
  }
}
