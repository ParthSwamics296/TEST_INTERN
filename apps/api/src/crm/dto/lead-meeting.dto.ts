import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  LeadMeetingStatus,
  MeetingInvitationStatus,
} from '../../generated/prisma/client.js';

export class CreateMeetingDto {
  @IsOptional()
  @IsUUID()
  leadId?: string;

  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  meetingUrl?: string;

  @IsOptional()
  @IsEnum(LeadMeetingStatus)
  status: LeadMeetingStatus = LeadMeetingStatus.SCHEDULED;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attendeeAccountIds?: string[];
}

export class UpdateMeetingDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  meetingUrl?: string;

  @IsOptional()
  @IsEnum(LeadMeetingStatus)
  status?: LeadMeetingStatus;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attendeeAccountIds?: string[];
}

export class RespondMeetingDto {
  @IsEnum(MeetingInvitationStatus)
  status!: MeetingInvitationStatus;
}

export class ListMeetingsDto {
  @IsOptional()
  @IsUUID()
  leadId?: string;

  @IsOptional()
  @IsEnum(LeadMeetingStatus)
  status?: LeadMeetingStatus;

  @IsOptional()
  @IsUUID()
  organizerAccountId?: string;

  @IsOptional()
  @IsUUID()
  attendeeAccountId?: string;

  @IsOptional()
  @IsUUID()
  participantAccountId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @IsOptional()
  @IsString()
  sortBy?: string;

  @IsOptional()
  @Transform(({ value }) => (value === 'asc' ? 'asc' : 'desc'))
  sortOrder?: 'asc' | 'desc';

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

