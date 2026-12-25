import { Controller, Get, Headers, Query, UseGuards } from '@nestjs/common';
import {
  type BookingStatsJson,
  type OwnerStatsJson,
  staffRoles,
  type StatsQuery,
  statsQuery,
} from '@reservo/contracts';
import { BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { CatalogClient } from '../catalog/catalog-client.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { StatsService } from './stats.service.js';

/** Platform-wide counts. Never asks Catalog. */
@Controller('admin/stats')
@UseGuards(BearerAuthGuard)
@Roles(...staffRoles)
export class StaffStatsController {
  constructor(private readonly stats: StatsService) {}

  @Get()
  get(@Query(new ZodValidationPipe(statsQuery)) query: StatsQuery): Promise<BookingStatsJson> {
    return this.stats.byStatus(query);
  }
}

/** Counts and revenue for the venues Catalog says are the caller's. */
@Controller('owner/stats')
@UseGuards(BearerAuthGuard)
@Roles('owner')
export class OwnerStatsController {
  constructor(
    private readonly stats: StatsService,
    private readonly catalog: CatalogClient,
  ) {}

  @Get()
  async get(
    @Headers('authorization') authorization: string,
    @Query(new ZodValidationPipe(statsQuery)) query: StatsQuery,
  ): Promise<OwnerStatsJson> {
    return this.stats.forVenues(await this.catalog.ownedVenues(authorization), query);
  }
}
