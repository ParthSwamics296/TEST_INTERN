import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { LeadContactRole } from '../../generated/prisma/client.js';

export class CreateContactDto {
  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @IsOptional()
  @IsString()
  address?: string;
}

export class UpdateContactDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @IsOptional()
  @IsString()
  address?: string;
}

export class LinkLeadContactDto {
  @IsOptional()
  @IsUUID()
  contactId?: string;

  // Alternatively inline new contact creation
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsEnum(LeadContactRole)
  role: LeadContactRole = LeadContactRole.OTHER;

  @IsOptional()
  @IsBoolean()
  isPrimary = false;
}

export class UpdateLeadContactDto {
  @IsOptional()
  @IsEnum(LeadContactRole)
  role?: LeadContactRole;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class ListContactsQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(['ALL', 'LEADS', 'PROJECTS', 'CLIENTS', 'UNLINKED'])
  filter?: 'ALL' | 'LEADS' | 'PROJECTS' | 'CLIENTS' | 'UNLINKED';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 25;
}

export class LinkEntityDto {
  @IsIn(['LEAD', 'PROJECT', 'CLIENT'])
  entityType!: 'LEAD' | 'PROJECT' | 'CLIENT';

  @IsUUID()
  entityId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  role?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class UnlinkEntityDto {
  @IsIn(['LEAD', 'PROJECT', 'CLIENT'])
  entityType!: 'LEAD' | 'PROJECT' | 'CLIENT';

  @IsUUID()
  entityId!: string;
}
