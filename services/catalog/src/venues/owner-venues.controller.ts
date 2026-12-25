import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type EmbedOriginsDto,
  embedOriginsDto,
  type ExceptionCreateDto,
  exceptionCreateDto,
  type OpeningHoursDto,
  openingHoursDto,
  type OwnerVenueListJson,
  type PricingRuleCreateDto,
  pricingRuleCreateDto,
  type ResourceCreateDto,
  resourceCreateDto,
  type ResourceUpdateDto,
  resourceUpdateDto,
  type ServiceCreateDto,
  serviceCreateDto,
  type ServiceUpdateDto,
  serviceUpdateDto,
  type VenueCreateDto,
  venueCreateDto,
  type VenueUpdateDto,
  venueUpdateDto,
} from '@reservo/contracts';
import { type AuthenticatedRequest, BearerAuthGuard, Roles } from '@reservo/nest-auth';
import { idParam } from '../common/params.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { VenuesService } from './venues.service.js';

/** Owner-only management of the caller's own venues. */
@Controller()
@UseGuards(BearerAuthGuard)
@Roles('owner')
export class OwnerVenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get('owner/venues')
  async list(@Req() req: AuthenticatedRequest): Promise<OwnerVenueListJson> {
    return { items: await this.venues.ownerVenues(req.auth.sub) };
  }

  @Get('owner/venues/:venueId')
  read(@Req() req: AuthenticatedRequest, @Param('venueId', idParam()) venueId: string) {
    return this.venues.ownerVenue(req.auth.sub, venueId);
  }

  @Post('venues')
  create(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(venueCreateDto)) body: VenueCreateDto,
  ) {
    return this.venues.createVenue(req.auth.sub, body);
  }

  @Patch('venues/:venueId')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(venueUpdateDto)) body: VenueUpdateDto,
  ) {
    return this.venues.updateVenue(req.auth.sub, venueId, body);
  }

  @Put('venues/:venueId/embed')
  setEmbed(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(embedOriginsDto)) body: EmbedOriginsDto,
  ) {
    return this.venues.setEmbedOrigins(req.auth.sub, venueId, body);
  }

  @Post('venues/:venueId/resubmit')
  @HttpCode(200)
  resubmit(@Req() req: AuthenticatedRequest, @Param('venueId', idParam()) venueId: string) {
    return this.venues.resubmit(req.auth.sub, venueId);
  }

  @Post('venues/:venueId/archive')
  @HttpCode(200)
  archive(@Req() req: AuthenticatedRequest, @Param('venueId', idParam()) venueId: string) {
    return this.venues.archiveVenue(req.auth.sub, venueId);
  }

  @Post('venues/:venueId/resources')
  createResource(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(resourceCreateDto)) body: ResourceCreateDto,
  ) {
    return this.venues.createResource(req.auth.sub, venueId, body);
  }

  @Patch('venues/:venueId/resources/:resourceId')
  updateResource(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('resourceId', idParam()) resourceId: string,
    @Body(new ZodValidationPipe(resourceUpdateDto)) body: ResourceUpdateDto,
  ) {
    return this.venues.updateResource(req.auth.sub, venueId, resourceId, body);
  }

  @Post('venues/:venueId/resources/:resourceId/archive')
  @HttpCode(200)
  archiveResource(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('resourceId', idParam()) resourceId: string,
  ) {
    return this.venues.archiveResource(req.auth.sub, venueId, resourceId);
  }

  @Post('venues/:venueId/services')
  createService(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(serviceCreateDto)) body: ServiceCreateDto,
  ) {
    return this.venues.createService(req.auth.sub, venueId, body);
  }

  @Patch('venues/:venueId/services/:serviceId')
  updateService(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('serviceId', idParam()) serviceId: string,
    @Body(new ZodValidationPipe(serviceUpdateDto)) body: ServiceUpdateDto,
  ) {
    return this.venues.updateService(req.auth.sub, venueId, serviceId, body);
  }

  @Post('venues/:venueId/services/:serviceId/archive')
  @HttpCode(200)
  archiveService(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('serviceId', idParam()) serviceId: string,
  ) {
    return this.venues.archiveService(req.auth.sub, venueId, serviceId);
  }

  @Put('venues/:venueId/opening-hours')
  setOpeningHours(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(openingHoursDto)) body: OpeningHoursDto,
  ) {
    return this.venues.setOpeningHours(req.auth.sub, venueId, body);
  }

  @Post('venues/:venueId/exceptions')
  addException(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Body(new ZodValidationPipe(exceptionCreateDto)) body: ExceptionCreateDto,
  ) {
    return this.venues.addException(req.auth.sub, venueId, body);
  }

  @Delete('venues/:venueId/exceptions/:exceptionId')
  @HttpCode(204)
  deleteException(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('exceptionId', idParam()) exceptionId: string,
  ) {
    return this.venues.deleteException(req.auth.sub, venueId, exceptionId);
  }

  @Post('venues/:venueId/services/:serviceId/pricing-rules')
  addPricingRule(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('serviceId', idParam()) serviceId: string,
    @Body(new ZodValidationPipe(pricingRuleCreateDto)) body: PricingRuleCreateDto,
  ) {
    return this.venues.addPricingRule(req.auth.sub, venueId, serviceId, body);
  }

  @Delete('venues/:venueId/services/:serviceId/pricing-rules/:ruleId')
  @HttpCode(204)
  deletePricingRule(
    @Req() req: AuthenticatedRequest,
    @Param('venueId', idParam()) venueId: string,
    @Param('serviceId', idParam()) serviceId: string,
    @Param('ruleId', idParam()) ruleId: string,
  ) {
    return this.venues.deletePricingRule(req.auth.sub, venueId, serviceId, ruleId);
  }
}
