import { Controller, Get, Param, Query } from '@nestjs/common';
import { type AvailabilityQuery, availabilityQuery } from '@reservo/contracts';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AvailabilityService } from './availability.service.js';

/** Public: free slots of a service with a price each. */
@Controller('venues/:venueId/availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get()
  get(
    @Param('venueId', idParam()) venueId: string,
    @Query(new ZodValidationPipe(availabilityQuery)) query: AvailabilityQuery,
  ) {
    return this.availability.availability(venueId, query);
  }
}
