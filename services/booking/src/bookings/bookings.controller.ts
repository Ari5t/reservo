import { Controller, Get, UseGuards } from '@nestjs/common';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';

/** A client's own bookings. Owners and operators get 403. */
@Controller('bookings')
@UseGuards(BearerAuthGuard)
@Roles('client')
export class BookingsController {
  @Get()
  list() {
    return { items: [], nextCursor: null };
  }
}
