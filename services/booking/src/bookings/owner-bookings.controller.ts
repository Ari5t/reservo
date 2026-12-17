import { Controller, Get, Headers, Param, Query, UseGuards } from '@nestjs/common';
import { type OwnerBookingListQuery, ownerBookingListQuery } from '@reservo/contracts';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BookingsService } from './bookings.service.js';

/** A venue's bookings for its owner. Clients and operators get 403. */
@Controller('owner/venues')
@UseGuards(BearerAuthGuard)
@Roles('owner')
export class OwnerBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get(':venueId/bookings')
  list(
    @Param('venueId', idParam()) venueId: string,
    @Headers('authorization') authorization: string,
    @Query(new ZodValidationPipe(ownerBookingListQuery)) query: OwnerBookingListQuery,
  ) {
    return this.bookings.listForVenue(venueId, authorization, query);
  }
}
