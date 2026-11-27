import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateDailyWageDto {
  @IsUUID()
  @IsOptional()
  employeeId?: string;

  @IsNumber()
  @IsOptional()
  employeeNumber?: number;

  @IsString()
  @IsOptional()
  employeeName?: string;

  @IsDateString()
  @IsNotEmpty()
  date: string;

  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsUUID()
  @IsOptional()
  projectId?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hourlyRate?: number;

  @IsNumber()
  @Min(0)
  standardHours: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overtimeHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overtimePay?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  offDayPay?: number;

  @IsNumber()
  @IsOptional()
  adjustment?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  penalties?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  advanceDeduction?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fundPenalty?: number;

  @IsString()
  @IsOptional()
  remarks?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsOptional()
  allowUpdate?: boolean;
}

export class CheckConflictItemDto {
  @IsString()
  @IsNotEmpty()
  clientRefId: string;

  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsUUID()
  @IsOptional()
  employeeId?: string;

  @IsNumber()
  @IsOptional()
  employeeNumber?: number;

  @IsDateString()
  @IsNotEmpty()
  date: string;
}

export class CheckConflictsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CheckConflictItemDto)
  items: CheckConflictItemDto[];
}

export class UpdateDailyWageDto {
  @IsDateString()
  @IsOptional()
  date?: string;

  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsUUID()
  @IsOptional()
  projectId?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hourlyRate?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  standardHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overtimeHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overtimePay?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  offDayPay?: number;

  @IsNumber()
  @IsOptional()
  adjustment?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  penalties?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  advanceDeduction?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fundPenalty?: number;

  @IsString()
  @IsOptional()
  remarks?: string;

  @IsString()
  @IsOptional()
  status?: string;
}

export class BatchDailyWageItemDto {
  @IsUUID()
  @IsNotEmpty()
  employeeId: string;

  @IsNumber()
  @Min(0)
  standardHours: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  overtimeHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hourlyRate?: number;

  @IsNumber()
  @IsOptional()
  adjustment?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  penalties?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  advanceDeduction?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  fundPenalty?: number;

  @IsString()
  @IsOptional()
  remarks?: string;
}

export class BatchCreateDailyWagesDto {
  @IsDateString()
  @IsNotEmpty()
  date: string;

  @IsUUID()
  @IsOptional()
  projectId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchDailyWageItemDto)
  entries: BatchDailyWageItemDto[];
}
