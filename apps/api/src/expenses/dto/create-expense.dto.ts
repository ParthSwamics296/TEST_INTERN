import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateExpenseDto {
  @IsDateString()
  date!: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  paidByEmployeeId?: string;

  @IsOptional()
  @IsBoolean()
  paidByCompany?: boolean;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  recipientEmployeeId?: string;

  @IsOptional()
  @IsString()
  recipientName?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  periodicBillId?: string;

  @IsString()
  categoryKey!: string;

  @IsString()
  particular!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsNumber()
  @Min(0)
  transactionCharge?: number;

  @IsString()
  paymentMode!: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  productPhotoKey?: string;

  @IsOptional()
  @IsString()
  invoicePhotoKey?: string;

  @IsOptional()
  @IsString()
  paymentReceiptKey?: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsNumber()
  @Min(0)
  latePenalty?: number;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  createdFrom?: string;
}
