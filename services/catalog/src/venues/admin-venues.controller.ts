import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  type AdminVenueListQuery,
  adminVenueListQuery,
  type VenueReasonDto,
  venueReasonDto,
} from '@reservo/contracts';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { TRANSITIONS } from './transitions.js';
import { VenuesService } from './venues.service.js';

/** Platform staff: the moderation queue and the decisions on any venue. */
@Controller('admin/venues')
@UseGuards(BearerAuthGuard)
@Roles(...TRANSITIONS.approve.roles)
export class AdminVenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  list(@Query(new ZodValidationPipe(adminVenueListQuery)) query: AdminVenueListQuery) {
    return this.venues.adminList(query);
  }

  @Get(':venueId')
  read(@Param('venueId', idParam()) venueId: string) {
    return this.venues.adminVenue(venueId);
  }

  @Post(':venueId/approve')
  @HttpCode(200)
  approve(@Param('venueId', idParam()) venueId: string) {
    return this.venues.decide('approve', venueId);
  }

  @Post(':venueId/reject')
  @HttpCode(200)
  @Roles(...TRANSITIONS.reject.roles)
  reject(
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(venueReasonDto)) body: VenueReasonDto,
  ) {
    return this.venues.decide('reject', venueId, body.reason);
  }

  @Post(':venueId/suspend')
  @HttpCode(200)
  @Roles(...TRANSITIONS.suspend.roles)
  suspend(
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(venueReasonDto)) body: VenueReasonDto,
  ) {
    return this.venues.decide('suspend', venueId, body.reason);
  }

  @Post(':venueId/restore')
  @HttpCode(200)
  @Roles(...TRANSITIONS.restore.roles)
  restore(@Param('venueId', idParam()) venueId: string) {
    return this.venues.decide('restore', venueId);
  }
}
