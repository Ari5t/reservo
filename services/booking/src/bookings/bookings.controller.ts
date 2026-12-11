import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type BookingCreateDto,
  bookingCreateDto,
  type BookingListQuery,
  bookingListQuery,
} from '@reservo/contracts';
import { type AuthenticatedRequest, BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BookingsService } from './bookings.service.js';

/** A client's own bookings. Owners and operators get 403. */
@Controller('bookings')
@UseGuards(BearerAuthGuard)
@Roles('client')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  list(
    @Req() req: AuthenticatedRequest,
    @Query(new ZodValidationPipe(bookingListQuery)) query: BookingListQuery,
  ) {
    return this.bookings.list(req.auth.sub, query);
  }

  @Get(':id')
  get(@Req() req: AuthenticatedRequest, @Param('id', idParam()) id: string) {
    return this.bookings.get(req.auth.sub, id);
  }

  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(bookingCreateDto)) body: BookingCreateDto,
  ) {
    if (!idempotencyKey || idempotencyKey.length > 255) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Validation failed',
        errors: [{ field: 'Idempotency-Key', message: 'Required, up to 255 characters' }],
      });
    }
    return this.bookings.create(req.auth.sub, idempotencyKey, body);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Req() req: AuthenticatedRequest, @Param('id', idParam()) id: string) {
    return this.bookings.cancel(req.auth.sub, id);
  }
}
