import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type BookingCancelDto,
  bookingCancelDto,
  type OwnerBookingListQuery,
  ownerBookingListQuery,
} from '@reservo/contracts';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { CatalogClient } from '../catalog/catalog-client.js';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BookingsService } from './bookings.service.js';

/**
 * A venue's bookings for its owner. Clients and operators get 403. Catalog must first confirm
 * the caller owns the venue (404 if not, 503 if it cannot say).
 */
@Controller('owner/venues')
@UseGuards(BearerAuthGuard)
@Roles('owner')
export class OwnerBookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly catalog: CatalogClient,
  ) {}

  @Get(':venueId/bookings')
  async list(
    @Param('venueId', idParam()) venueId: string,
    @Headers('authorization') authorization: string,
    @Query(new ZodValidationPipe(ownerBookingListQuery)) query: OwnerBookingListQuery,
  ) {
    await this.catalog.assertOwner(venueId, authorization);
    return this.bookings.listForVenue(venueId, query);
  }

  @Post(':venueId/bookings/:bookingId/cancel')
  @HttpCode(200)
  async cancel(
    @Param('venueId', idParam()) venueId: string,
    @Param('bookingId', idParam()) bookingId: string,
    @Headers('authorization') authorization: string,
    @Body(new ZodValidationPipe(bookingCancelDto)) body: BookingCancelDto,
  ) {
    await this.catalog.assertOwner(venueId, authorization);
    return this.bookings.cancelForVenue(venueId, bookingId, 'owner', body.reason);
  }
}
