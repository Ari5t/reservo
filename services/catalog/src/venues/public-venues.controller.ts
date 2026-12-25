import { Controller, Get, Param, Query } from '@nestjs/common';
import { type VenueListQuery, venueListQuery } from '@reservo/contracts';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { VenuesService } from './venues.service.js';

/** Public reads: active venues only, never the owner id. */
@Controller('venues')
export class PublicVenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  list(@Query(new ZodValidationPipe(venueListQuery)) query: VenueListQuery) {
    return this.venues.list(query);
  }

  @Get(':venueId')
  read(@Param('venueId', idParam()) venueId: string) {
    return this.venues.publicVenue(venueId);
  }

  /** For a venue of any status: the public site decides framing before it shows anything. */
  @Get(':venueId/embed')
  embed(@Param('venueId', idParam()) venueId: string) {
    return this.venues.embedOrigins(venueId);
  }
}
