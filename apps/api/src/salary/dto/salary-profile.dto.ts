import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertSalaryProfileDto {
  @IsUUID()
  employeeId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseMonthlySalary!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  openingBalance?: number;

  @IsOptional()
  @IsString()
  openingBalanceDate?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  salaryDay?: number;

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

  @IsOptional()
  @IsString()
  @MaxLength(50)
  accountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  uan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  pfNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  esicNumber?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
