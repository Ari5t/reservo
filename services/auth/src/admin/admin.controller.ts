import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  type PipeTransform,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AdminUserJson,
  type AdminUserListJson,
  type AdminUserListQuery,
  adminUserListQuery,
  type CreateStaffDto,
  createStaffDto,
  type StaffAccountJson,
  type StaffListJson,
  staffRoles,
  type StatsQuery,
  statsQuery,
  type UserStatsJson,
} from '@reservo/contracts';
import { z } from 'zod';
import { BearerAuthGuard } from '../auth/bearer-auth.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AdminService } from './admin.service.js';
import { StaffGuard, type StaffRequest, StaffRoles } from './staff.guard.js';

/** A malformed id names nothing: 404, like an unknown one. */
const uuid: PipeTransform<string, string> = {
  transform(value) {
    if (!z.guid().safeParse(value).success) throw new NotFoundException();
    return value;
  },
};

@Controller('admin')
@UseGuards(BearerAuthGuard, StaffGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  @StaffRoles(staffRoles)
  stats(@Query(new ZodValidationPipe(statsQuery)) query: StatsQuery): Promise<UserStatsJson> {
    return this.admin.stats(query);
  }

  @Post('staff')
  createStaff(
    @Req() request: StaffRequest,
    @Body(new ZodValidationPipe(createStaffDto)) body: CreateStaffDto,
  ): Promise<StaffAccountJson> {
    return this.admin.createStaff(request.staff, body);
  }

  @Get('staff')
  listStaff(): Promise<StaffListJson> {
    return this.admin.listStaff();
  }

  @Post('staff/:id/deactivate')
  @HttpCode(200)
  deactivate(
    @Req() request: StaffRequest,
    @Param('id', uuid) id: string,
  ): Promise<StaffAccountJson> {
    return this.admin.deactivate(request.staff, id);
  }

  @Get('users')
  listUsers(
    @Query(new ZodValidationPipe(adminUserListQuery)) query: AdminUserListQuery,
  ): Promise<AdminUserListJson> {
    return this.admin.listUsers(query);
  }

  @Post('users/:id/block')
  @HttpCode(200)
  block(@Param('id', uuid) id: string): Promise<AdminUserJson> {
    return this.admin.block(id);
  }

  @Post('users/:id/unblock')
  @HttpCode(200)
  unblock(@Param('id', uuid) id: string): Promise<AdminUserJson> {
    return this.admin.unblock(id);
  }
}
