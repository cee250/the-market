import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser } from '../auth/auth.service';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { VendorsService } from './vendors.service';

type RequestWithUser = Request & { user: AuthUser };

class VendorActionDto {
  @IsIn(['ACTIVATE', 'SUSPEND', 'DEACTIVATE', 'REACTIVATE'])
  action!: 'ACTIVATE' | 'SUSPEND' | 'DEACTIVATE' | 'REACTIVATE';

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsUUID()
  packageId?: string;
}

class ChangePackageDto {
  @IsUUID()
  packageId!: string;
}

class CreateVendorDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(2) businessName!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(3) phone!: string;
  @IsString() @MinLength(2) location!: string;
  @IsString() @MinLength(8) password!: string;
  @IsOptional() @IsString() packageName?: string;
}

@Controller('vendors')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN')
export class VendorsController {
  constructor(private readonly vendors: VendorsService) {}

  @Post('admin')
  create(@Req() request: RequestWithUser, @Body() body: CreateVendorDto) { return this.vendors.createVendor(request.user, body); }

  @Get('admin')
  list(@Req() request: RequestWithUser) {
    return this.vendors.listVendors(request.user);
  }

  @Post('admin/:id/action')
  action(@Req() request: RequestWithUser, @Param('id') id: string, @Body() body: VendorActionDto) {
    return this.vendors.transition(request.user, id, body.action, body.note, body.packageId);
  }

  @Post('admin/:id/package')
  changePackage(@Req() request: RequestWithUser, @Param('id') id: string, @Body() body: ChangePackageDto) {
    return this.vendors.changePackage(request.user, id, body.packageId);
  }

  @Delete('admin/:id')
  remove(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.vendors.remove(request.user, id);
  }
}
