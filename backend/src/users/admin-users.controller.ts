import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FbAdminGuard } from '../fb-ingestion/fb-admin.guard';
import {
  AdminUsersService,
  type AdminUserSegment,
  type AdminUserSort,
} from './admin-users.service';

@Controller('api/admin/users')
@UseGuards(FbAdminGuard)
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get('analytics')
  getAnalytics(@Query('days') days?: string) {
    return this.adminUsersService.getUsersAnalytics(
      days ? Number(days) : undefined,
    );
  }

  @Get()
  listUsers(
    @Query('segment') segment?: AdminUserSegment,
    @Query('search') search?: string,
    @Query('sort') sort?: AdminUserSort,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminUsersService.listUsers({
      segment,
      search,
      sort,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':id')
  getUserDetail(@Param('id') id: string) {
    return this.adminUsersService.getUserDetail(id);
  }

  @Patch(':id/ban')
  updateBanStatus(
    @Param('id') id: string,
    @Body() body: { banned: boolean; reason?: string },
    @Req() req: { adminUser?: { _id?: any } },
  ) {
    return this.adminUsersService.updateUserBanStatus(
      id,
      String(req.adminUser?._id || ''),
      {
        banned: Boolean(body?.banned),
        reason: body?.reason,
      },
    );
  }
}
