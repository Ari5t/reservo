import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { staffRoles, statsQuery, type VenueStatsJson } from '@reservo/contracts';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { VenuesService } from './venues.service.js';

@Controller('admin/stats')
@UseGuards(BearerAuthGuard)
@Roles(...staffRoles)
export class AdminStatsController {
  constructor(private readonly venues: VenuesService) {}

  /** `days` is accepted and ignored: these numbers are as of now. */
  @Get()
  stats(@Query(new ZodValidationPipe(statsQuery)) _query: unknown): Promise<VenueStatsJson> {
    return this.venues.statusCounts();
  }
}
