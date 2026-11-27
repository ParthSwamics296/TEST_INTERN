import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CalculatePayrollPreviewDto {
  @IsUUID()
  employeeId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(28)
  @Max(31)
  totalDaysInMonth?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  fullDays!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  halfDays!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  offDays!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  paidLeave!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  overtime?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  penalties?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  extras?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  loanAdvanceDeduction?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  fundPenalty?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  arrears?: number;
}

export class ProcessPayrollDto extends CalculatePayrollPreviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  ifscCode?: string;
}

export class BatchProcessPayrollDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProcessPayrollDto)
  payrolls!: ProcessPayrollDto[];
}
