import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class BudgetaryLineItemDto {
  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsNotEmpty()
  service!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  qty?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  height?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  width?: number;

  @IsString()
  @IsOptional()
  pixelPitch?: string;

  @IsNumber()
  @Min(0)
  days!: number;

  @IsNumber()
  @Min(0)
  rate!: number;

  @IsString()
  @IsOptional()
  qtyUnit?: string;

  @IsString()
  @IsOptional()
  durationUnit?: string;

  @IsString()
  @IsOptional()
  rateUnit?: string;

  @IsNumber()
  @IsOptional()
  amount?: number;
}

export class CreateBudgetaryDto {
  @IsString()
  @IsNotEmpty()
  serviceTo!: string;

  @IsString()
  @IsNotEmpty()
  category!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetaryLineItemDto)
  @IsOptional()
  items?: BudgetaryLineItemDto[];

  @IsNumber()
  @IsOptional()
  height?: number;

  @IsNumber()
  @IsOptional()
  width?: number;

  @IsNumber()
  @IsOptional()
  days?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  baseRate?: number; // default 20

  @IsNumber()
  @Min(0)
  @IsOptional()
  serviceRatePercent?: number; // default 10

  @IsString()
  @IsOptional()
  pixelPitch?: string; // default "6.5 x 6 inches"

  @IsNumber()
  @Min(0)
  @IsOptional()
  discountPercent?: number; // default 0

  @IsNumber()
  @Min(0)
  @IsOptional()
  transportation?: number; // default 0

  @IsString()
  @IsOptional()
  runningHours?: string; // default "7:00 PM to 5:00 AM"

  @IsString()
  @IsOptional()
  budgetaryDate?: string; // e.g. "15-10-2026"

  @IsString()
  @IsOptional()
  scopeOfWork?: string;

  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  termsAndConditions?: string[];

  @IsString()
  @IsOptional()
  mode?: 'new' | 'replace';

  @IsString()
  @IsOptional()
  budgetaryId?: string;

  @IsString()
  @IsOptional()
  targetFileId?: string;
}
