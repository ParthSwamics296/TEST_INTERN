import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateBillRecordDto {
  @IsDateString()
  date!: string;

  @IsEnum(['INITIAL', 'BILL', 'INCREMENT', 'DISCONTINUED', 'ADJUSTMENT'])
  type!: 'INITIAL' | 'BILL' | 'INCREMENT' | 'DISCONTINUED' | 'ADJUSTMENT';

  @IsNumber()
  amount!: number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : 1.0))
  @IsNumber()
  @Min(0.1)
  periodMonths?: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}
