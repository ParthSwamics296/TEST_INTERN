import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class SaveCycleRecordDto {
  @IsUUID()
  @IsNotEmpty()
  billId!: string;

  @IsNumber()
  @Min(1)
  @Max(12)
  month!: number;

  @IsNumber()
  @Min(2020)
  @Max(2100)
  year!: number;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  remarks?: string;
}

export class BatchCycleItemDto {
  @IsUUID()
  @IsNotEmpty()
  billId!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsString()
  @IsOptional()
  remarks?: string;
}

export class BatchSaveCycleRecordsDto {
  @IsNumber()
  @Min(1)
  @Max(12)
  month!: number;

  @IsNumber()
  @Min(2020)
  @Max(2100)
  year!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchCycleItemDto)
  items!: BatchCycleItemDto[];
}
