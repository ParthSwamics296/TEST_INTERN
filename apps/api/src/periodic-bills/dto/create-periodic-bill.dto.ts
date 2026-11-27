import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreatePeriodicBillDto {
  @IsString()
  name!: string;

  @IsString()
  categoryKey!: string;

  @IsOptional()
  @IsInt()
  categoryCode?: number;

  @IsInt()
  @Min(1)
  @Max(31)
  billingDay!: number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : 1.0))
  @IsNumber()
  @Min(0.1)
  periodMonths?: number;

  @IsNumber()
  @Min(0)
  monthlyAmount!: number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : 0))
  @IsNumber()
  @Min(0)
  securityDeposit?: number;

  @IsOptional()
  @IsString()
  vendorPayee?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsEnum(['ACTIVE', 'DISCONTINUED', 'UPCOMING'])
  status?: 'ACTIVE' | 'DISCONTINUED' | 'UPCOMING';

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  discontinuedDate?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}
