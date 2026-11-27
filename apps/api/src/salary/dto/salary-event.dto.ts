import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class RecordSalaryUpdateDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  date!: string;

  @IsIn(['HIRED', 'SALARY_UPDATE', 'ADJUSTMENT'])
  type!: 'HIRED' | 'SALARY_UPDATE' | 'ADJUSTMENT';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  newSalary?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RecordTurnoverDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  exitDate!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
