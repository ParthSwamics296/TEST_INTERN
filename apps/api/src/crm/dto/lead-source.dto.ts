import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  LeadSourcePlatform,
  LeadSourceStatus,
  LeadSourceType,
} from '../../generated/prisma/client.js';

export class CreateLeadSourceDto {
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  code!: string;

  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @IsEnum(LeadSourceType)
  type!: LeadSourceType;

  @IsOptional()
  @IsEnum(LeadSourcePlatform)
  platform: LeadSourcePlatform = LeadSourcePlatform.MANUAL;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  externalId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(LeadSourceStatus)
  status: LeadSourceStatus = LeadSourceStatus.ACTIVE;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class UpdateLeadSourceDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name?: string;

  @IsOptional()
  @IsEnum(LeadSourceType)
  type?: LeadSourceType;

  @IsOptional()
  @IsEnum(LeadSourcePlatform)
  platform?: LeadSourcePlatform;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  externalId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(LeadSourceStatus)
  status?: LeadSourceStatus;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsDateString()
  endsAt?: string;
}

export class ListLeadSourcesDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @IsOptional()
  @IsEnum(LeadSourceType)
  type?: LeadSourceType;

  @IsOptional()
  @IsEnum(LeadSourcePlatform)
  platform?: LeadSourcePlatform;

  @IsOptional()
  @IsEnum(LeadSourceStatus)
  status?: LeadSourceStatus;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeDeleted?: boolean;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  archivedOnly?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}
