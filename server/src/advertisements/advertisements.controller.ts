import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsBoolean, IsDateString, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import type { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser } from '../auth/auth.service';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AdvertisementsService } from './advertisements.service';

type RequestWithUser = Request & { user: AuthUser };
type UploadedImageFile = { buffer: Buffer; mimetype: string; size: number };

class AdvertisementCreateDto {
  @IsString() @MinLength(2) advertiserName!: string;
  @IsString() @MinLength(2) title!: string;
  @IsString() @MinLength(1) imageUrl!: string;
  @IsOptional() @IsString() linkUrl?: string;
  @IsInt() @Min(0) amount!: number;
  @IsOptional() @IsInt() @Min(0) amountPaid?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsString() adminNote?: string;
}

class AdvertisementUpdateDto {
  @IsOptional() @IsString() @MinLength(2) advertiserName?: string;
  @IsOptional() @IsString() @MinLength(2) title?: string;
  @IsOptional() @IsString() @MinLength(1) imageUrl?: string;
  @IsOptional() @IsString() linkUrl?: string | null;
  @IsOptional() @IsInt() @Min(0) amount?: number;
  @IsOptional() @IsInt() @Min(0) amountPaid?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsDateString() expiresAt?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsString() adminNote?: string | null;
}

@Controller('advertisements')
export class AdvertisementsController {
  constructor(private readonly advertisements: AdvertisementsService) {}

  /** Storefront slides: active and unexpired only, no pricing data. */
  @Get('public')
  listPublic() {
    return this.advertisements.listPublic();
  }

  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  listAdmin(@Req() request: RequestWithUser) {
    return this.advertisements.listAdmin(request.user);
  }

  @Post('admin/images/sign')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  @HttpCode(200)
  signCloudinaryUpload(@Req() request: RequestWithUser) {
    return this.advertisements.signCloudinaryUpload(request.user);
  }

  /** Fallback local picture upload used when Cloudinary is not configured. */
  @Post('admin/images/upload')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadLocalImage(@Req() request: RequestWithUser, @UploadedFile() file: UploadedImageFile) {
    return this.advertisements.uploadLocalImage(request.user, file);
  }

  @Post('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  create(@Req() request: RequestWithUser, @Body() body: AdvertisementCreateDto) {
    return this.advertisements.create(request.user, body);
  }

  @Patch('admin/:id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  update(@Req() request: RequestWithUser, @Param('id') id: string, @Body() body: AdvertisementUpdateDto) {
    return this.advertisements.update(request.user, id, body);
  }

  @Delete('admin/:id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  remove(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.advertisements.remove(request.user, id);
  }
}
