import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  type BookingCancelDto,
  bookingCancelDto,
  type OwnerBookingListQuery,
  ownerBookingListQuery,
} from '@reservo/contracts';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BookingsService } from './bookings.service.js';

/**
 * Any venue's bookings for superadmins and admins. Never asks Catalog, so staff can act while
 * it is down or the venue is archived.
 */
@Controller('admin/venues')
@UseGuards(BearerAuthGuard)
@Roles('superadmin', 'admin')
export class StaffBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get(':venueId/bookings')
  list(
    @Param('venueId', idParam()) venueId: string,
    @Query(new ZodValidationPipe(ownerBookingListQuery)) query: OwnerBookingListQuery,
  ) {
    return this.bookings.listForVenue(venueId, query);
  }

  @Post(':venueId/bookings/cancel')
  @HttpCode(200)
  cancelAll(
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(bookingCancelDto)) body: BookingCancelDto,
  ) {
    return this.bookings.cancelAllForVenue(venueId, body.reason);
  }

  @Post(':venueId/bookings/:bookingId/cancel')
  @HttpCode(200)
  cancel(
    @Param('venueId', idParam()) venueId: string,
    @Param('bookingId', idParam()) bookingId: string,
    @Body(new ZodValidationPipe(bookingCancelDto)) body: BookingCancelDto,
  ) {
    return this.bookings.cancelForVenue(venueId, bookingId, 'staff', body.reason);
  }
}
